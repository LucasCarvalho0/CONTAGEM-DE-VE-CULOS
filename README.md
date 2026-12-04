# Contagem de Veículos por QR Code

Sistema web para contagem, conferência e localização de veículos em pátio automotivo.
Lê o QR Code da etiqueta, extrai **somente o VIN**, associa ao bloco informado, grava no PostgreSQL, bloqueia duplicidades e exporta Excel.

Stack: Next.js 15 (App Router) · TypeScript · Tailwind · PostgreSQL · Prisma · Zod · ZXing · ExcelJS · Vitest · Playwright.

## Instalação local

```bash
npm install
cp .env.example .env        # preencha DATABASE_URL e DIRECT_URL
npx prisma migrate dev --name init
psql "$DIRECT_URL" -f prisma/extra_constraints.sql   # índices parciais (1 contagem e 1 bloco abertos)
npm run dev                 # http://localhost:3000
```

A câmera só funciona em HTTPS (ou `localhost`). Na Vercel o HTTPS já é automático.

## Banco de dados

Use um PostgreSQL externo compatível com serverless (Neon, Supabase, Vercel Postgres etc.).

- `DATABASE_URL`: URL **com pool** (pgbouncer), usada pela aplicação.
- `DIRECT_URL`: URL **direta**, usada nas migrações.
- Entidades: `CountSession`, `BlockBatch`, `VehicleRecord`, `AuditLog`.
- Unicidade `(countSessionId, vin)` garante um VIN por contagem, mesmo com leituras simultâneas.
- `prisma/extra_constraints.sql` cria os índices parciais que o Prisma não expressa. Execute uma vez após a migração.

## Deploy na Vercel

1. Suba o projeto para um repositório Git e importe na Vercel.
2. Configure `DATABASE_URL` e `DIRECT_URL` (e, se quiser, as variáveis do `.env.example`).
3. Antes do primeiro deploy, rode `npx prisma migrate deploy` e o `extra_constraints.sql` contra o banco de produção.
4. Faça o deploy. As rotas de API usam runtime Node.js.

**Acesso:** a aplicação não tem login, por requisito. Para uso interno, proteja o link na infraestrutura
(Vercel Deployment Protection, Vercel Firewall, VPN ou proxy com autenticação). Sem login, não é possível saber quem fez cada operação, e o sistema não simula isso.

## Como funciona

- **Coletor (teclado/HID):** o campo recebe o texto e processa em Enter ou Tab (`NEXT_PUBLIC_SCAN_TERMINATORS`). Opcionalmente por tempo ocioso (`NEXT_PUBLIC_SCAN_IDLE_MS`). O teclado virtual fica desligado; o botão de teclado o liga.
- **Câmera:** leitura contínua com câmera traseira, lanterna quando suportada, e supressão do mesmo QR enquanto enquadrado.
- **Extração do VIN** (`src/application/vin.ts`): estratégias em ordem: campo rotulado (`VIN`/`CHASSI`), trecho de 17 caracteres delimitado, e (opcional, desligada) últimos 17 caracteres. Nunca altera, corrige ou completa caracteres; só normaliza minúsculas para maiúsculas. Candidatos múltiplos distintos → "Leitura ambígua". Nada é salvo nesses casos.
  O padrão real dos QR Codes da operação precisa ser validado com amostras; ajuste as estratégias conforme necessário.
- **Offline:** leituras sem conexão ficam no IndexedDB como *pendentes*, com `clientRequestId` para idempotência, e sincronizam ao voltar a rede. Pendentes não contam como registradas e bloqueiam finalizar bloco e encerrar contagem. Rejeitadas aparecem para o operador descartar.
- **Exclusão:** só em contagem aberta; renumera os registros seguintes (sem lacunas) e grava o registro apagado no `AuditLog`.
- **Fuso:** exibição em America/Sao_Paulo; filtros por dia usam UTC-03:00.

## Regras de negócio principais

Sem registro sem bloco ativo · um bloco aberto por vez · VIN único por contagem · numeração contínua entre blocos · retorno a bloco antigo cria novo lote · conferência nunca altera dados · contagem encerrada é imutável · Excel só com registros vigentes (excluídos não entram).

## API

`POST /api/counts` · `GET /api/counts/active` · `GET /api/counts/:id` · `POST /api/counts/:id/finish`
`POST /api/blocks` · `GET /api/blocks/:id` · `POST /api/blocks/:id/finish`
`POST|GET /api/vehicles` · `DELETE /api/vehicles/:id` · `POST /api/conference`
`GET /api/history` · `GET /api/history/:id` · `GET /api/export/:countId?block=` · `GET /api/export?from=&to=&block=`

## Testes

```bash
npm test                                   # unitários (VIN) + integração se TEST_DATABASE_URL estiver definido
TEST_DATABASE_URL=postgresql://... npm test  # use um banco descartável: os testes apagam as tabelas
npm run e2e                                # Playwright (desktop e mobile)
```

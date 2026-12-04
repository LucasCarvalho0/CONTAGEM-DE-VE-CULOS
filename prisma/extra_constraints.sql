-- Execute UMA vez após "prisma migrate deploy".
-- Garantem no banco: no máximo 1 contagem aberta e 1 bloco aberto por contagem.
CREATE UNIQUE INDEX IF NOT EXISTS "one_active_count"
  ON "CountSession" ((true)) WHERE "status" = 'IN_PROGRESS';
CREATE UNIQUE INDEX IF NOT EXISTS "one_active_batch_per_count"
  ON "BlockBatch" ("countSessionId") WHERE "status" = 'IN_PROGRESS';

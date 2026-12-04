import { describe, expect, it } from 'vitest';
import { VinExtractionService, VinValidationService, MSG_AMBIGUOUS, MSG_NOT_FOUND } from '@/application/vin';

const VIN = '94DFCAP15VB203538';
const VIN2 = '94DFCAP15VB203539';
const svc = new VinExtractionService();

describe('VinValidationService', () => {
  const v = new VinValidationService();
  it('aceita VIN válido', () => expect(v.isValid(VIN)).toBe(true));
  it('rejeita tamanho incorreto', () => { expect(v.isValid(VIN.slice(1))).toBe(false); expect(v.isValid(VIN + 'A')).toBe(false); });
  it('rejeita I, O e Q', () => ['I', 'O', 'Q'].forEach((c) => expect(v.isValid(VIN.slice(0, 16) + c)).toBe(false)));
  it('rejeita minúsculas e especiais', () => { expect(v.isValid(VIN.toLowerCase())).toBe(false); expect(v.isValid('94DFCAP15VB20353-')).toBe(false); });
});

describe('VinExtractionService', () => {
  it('VIN puro', () => expect(svc.extract(VIN)).toMatchObject({ ok: true, vin: VIN }));
  it('VIN com espaços e quebra de linha do coletor', () => expect(svc.extract(`  ${VIN}\r\n`)).toMatchObject({ ok: true, vin: VIN }));
  it('informações adicionais', () => expect(svc.extract(`NISSAN|KICKS|2026|${VIN}|LOTE77`)).toMatchObject({ ok: true, vin: VIN }));
  it('VIN no final do conteúdo', () => expect(svc.extract(`MODELO=KICKS;COR=BRANCO;${VIN}`)).toMatchObject({ ok: true, vin: VIN }));
  it('VIN no meio do conteúdo', () => expect(svc.extract(`A1;B2;${VIN};C3;D4`)).toMatchObject({ ok: true, vin: VIN }));
  it('campo rotulado VIN/CHASSI', () => {
    expect(svc.extract(`COD=123;VIN:${VIN};X=1`)).toMatchObject({ ok: true, vin: VIN, strategy: 'labeled' });
    expect(svc.extract(`{"chassi":"${VIN}"}`)).toMatchObject({ ok: true, vin: VIN });
  });
  it('VIN incompleto é rejeitado', () => expect(svc.extract(VIN.slice(0, 16))).toEqual({ ok: false, code: 'NOT_FOUND', message: MSG_NOT_FOUND }));
  it('caracteres inválidos são rejeitados (sem corrigir O → 0)', () => {
    expect(svc.extract('94DFCAP15VB2O3538')).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });
  it('múltiplos candidatos válidos são ambíguos', () => {
    expect(svc.extract(`${VIN};${VIN2}`)).toEqual({ ok: false, code: 'AMBIGUOUS', message: MSG_AMBIGUOUS });
  });
  it('o mesmo VIN repetido não é ambíguo', () => expect(svc.extract(`${VIN};${VIN}`)).toMatchObject({ ok: true, vin: VIN }));
  it('conteúdo vazio', () => expect(svc.extract('   ')).toMatchObject({ ok: false }));
  it('sem delimitador: não adivinha (estratégia de sufixo desligada)', () => expect(svc.extract(`XYZ${VIN}`)).toMatchObject({ ok: false }));
  it('estratégia de sufixo, quando habilitada', () =>
    expect(new VinExtractionService(new VinValidationService(), { suffixFallback: true }).extract(`XYZ${VIN}`)).toMatchObject({ ok: true, vin: VIN }));
  it('preserva os caracteres originais', () => {
    const r = svc.extract(`x;${VIN};y`);
    expect(r.ok && r.vin).toBe(VIN);
  });
});

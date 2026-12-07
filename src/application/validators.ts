import { z } from 'zod';

export const blockNameSchema = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, ' ').toUpperCase())
  .pipe(
    z
      .string()
      .min(1, 'Informe o bloco.')
      .max(20, 'O bloco deve ter no máximo 20 caracteres.')
      .regex(/^[A-Z0-9][A-Z0-9 ._-]*$/, 'Use apenas letras, números, espaço, ponto, hífen ou sublinhado.'),
  );

export const startBlockSchema = z.object({ blockName: blockNameSchema });

export const registerVehicleSchema = z.object({
  rawContent: z.string().min(1, 'Leitura vazia.').max(4000),
  scanSource: z.enum(['INDUSTRIAL_SCANNER', 'CAMERA']),
  clientRequestId: z.string().min(8).max(100),
  countSessionId: z.string().min(1).max(100),
  blockBatchId: z.string().min(1).max(100),
});

export const conferenceSchema = z.object({ rawContent: z.string().min(1, 'Informe o chassi.').max(4000) });

/** Brasil não tem horário de verão desde 2019: America/Sao_Paulo = UTC-03:00 fixo. */
export const dayStart = (d: string) => new Date(`${d}T00:00:00.000-03:00`);
export const dayEnd = (d: string) => new Date(`${d}T23:59:59.999-03:00`);
export const isDay = (d: string | null | undefined): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);

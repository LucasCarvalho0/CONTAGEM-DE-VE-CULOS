/**
 * Extração e validação de VIN. Sem dependências de servidor: roda no navegador e no backend.
 * Regras: nunca altera, corrige ou completa caracteres. Apenas normaliza caixa (a-z → A-Z).
 */
export const MSG_NOT_FOUND = 'Não foi possível identificar o chassi. Realize uma nova leitura.';
export const MSG_AMBIGUOUS = 'Leitura ambígua. Não foi possível identificar o chassi com segurança.';

export class VinValidationService {
  private readonly pattern = /^[A-HJ-NPR-Z0-9]{17}$/;

  isValid(vin: string): boolean {
    return this.pattern.test(vin);
  }

  validate(vin: string): { valid: boolean; reason?: string } {
    if (vin.length !== 17) return { valid: false, reason: 'O chassi deve ter 17 caracteres.' };
    if (/[IOQ]/.test(vin)) return { valid: false, reason: 'O chassi não pode conter as letras I, O ou Q.' };
    if (!this.pattern.test(vin)) return { valid: false, reason: 'O chassi contém caracteres inválidos.' };
    return { valid: true };
  }
}

export interface VinStrategy {
  readonly name: string;
  /** Devolve candidatos brutos (já em maiúsculas), válidos ou não. */
  find(content: string): string[];
  /** Se true e houver qualquer candidato, esta estratégia decide sozinha. */
  readonly authoritative?: boolean;
}

/** VIN labels used by the handheld scanner prefix the chassis with #. */
export class HashPrefixedVinStrategy implements VinStrategy {
  readonly name = 'hash-prefixed';
  readonly authoritative = true;
  find(content: string): string[] {
    return [...content.matchAll(/#([A-Za-z0-9]{17})(?![A-Za-z0-9])/g)].map((m) => m[1].toUpperCase());
  }
}

/** Campos explicitamente rotulados: VIN: XXXXXXXXXXXXXXXXX / CHASSI=... / "vin":"..." */
export class LabeledFieldStrategy implements VinStrategy {
  readonly name = 'labeled';
  readonly authoritative = true;
  find(content: string): string[] {
    const re = /(?:\bVIN\b|\bCHASSI\b|\bCHASSIS\b)["']?\s*[:=\-]?\s*["']?\s*([A-Za-z0-9]{17})(?![A-Za-z0-9])/gi;
    return [...content.matchAll(re)].map((m) => m[1].toUpperCase());
  }
}

/** Trechos de exatamente 17 caracteres alfanuméricos delimitados por separadores. */
export class DelimitedTokenStrategy implements VinStrategy {
  readonly name = 'delimited';
  constructor(private readonly validator: VinValidationService) {}
  find(content: string): string[] {
    return content
      .split(/[^A-Za-z0-9]+/)
      .filter((t) => t.length === 17)
      .map((t) => t.toUpperCase())
      .filter((t) => this.validator.isValid(t));
  }
}

/** Opcional (desligada por padrão): últimos 17 caracteres do conteúdo. */
export class SuffixStrategy implements VinStrategy {
  readonly name = 'suffix';
  constructor(private readonly validator: VinValidationService) {}
  find(content: string): string[] {
    const t = content.trim().toUpperCase();
    const tail = t.slice(-17);
    return t.length >= 17 && this.validator.isValid(tail) ? [tail] : [];
  }
}

export type ExtractionResult =
  | { ok: true; vin: string; strategy: string }
  | { ok: false; code: 'NOT_FOUND' | 'AMBIGUOUS'; message: string };

export class VinExtractionService {
  private readonly strategies: VinStrategy[];

  constructor(
    private readonly validator = new VinValidationService(),
    options: { suffixFallback?: boolean; strategies?: VinStrategy[] } = {},
  ) {
    this.strategies = options.strategies ?? [
      new HashPrefixedVinStrategy(),
      new LabeledFieldStrategy(),
      new DelimitedTokenStrategy(validator),
      ...(options.suffixFallback ? [new SuffixStrategy(validator)] : []),
    ];
  }

  extract(rawContent: string): ExtractionResult {
    // eslint-disable-next-line no-control-regex
    const content = (rawContent ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    if (!content) return { ok: false, code: 'NOT_FOUND', message: MSG_NOT_FOUND };

    for (const strategy of this.strategies) {
      const raw = strategy.find(content);
      if (raw.length === 0) continue;
      const distinctRaw = new Set(raw);
      const valid = [...new Set(raw.filter((c) => this.validator.isValid(c)))];
      if (valid.length > 1) return { ok: false, code: 'AMBIGUOUS', message: MSG_AMBIGUOUS };
      if (strategy.authoritative) {
        // Campo rotulado decide sozinho: um único valor e válido, senão rejeita.
        if (valid.length === 1 && distinctRaw.size === 1) return { ok: true, vin: valid[0], strategy: strategy.name };
        return { ok: false, code: distinctRaw.size > 1 ? 'AMBIGUOUS' : 'NOT_FOUND', message: distinctRaw.size > 1 ? MSG_AMBIGUOUS : MSG_NOT_FOUND };
      }
      if (valid.length === 1) return { ok: true, vin: valid[0], strategy: strategy.name };
    }
    return { ok: false, code: 'NOT_FOUND', message: MSG_NOT_FOUND };
  }
}

const defaultService = new VinExtractionService(new VinValidationService(), {
  suffixFallback: process.env.NEXT_PUBLIC_VIN_SUFFIX_FALLBACK === 'true',
});
export const extractVin = (content: string) => defaultService.extract(content);
export const vinValidator = new VinValidationService();

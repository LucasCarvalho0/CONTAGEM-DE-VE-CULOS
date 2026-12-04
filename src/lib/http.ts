import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AppError } from '@/domain/errors';

const hits = new Map<string, { n: number; t: number }>();
const MAX = Number(process.env.RATE_LIMIT_MAX ?? 120);

function limited(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.t > 10_000) {
    hits.set(ip, { n: 1, t: now });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  h.n++;
  return h.n > MAX;
}

type Handler = (req: Request, params: Record<string, string>) => Promise<unknown>;

/** Envolve um handler: rate limit, tratamento de erros e respostas JSON padronizadas. */
export function api(fn: Handler, okStatus = 200) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return async (req: Request, ctx?: { params?: Promise<any> }) => {
    try {
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
      if (limited(ip)) throw new AppError(429, 'RATE_LIMIT', 'Muitas requisições. Aguarde um instante.');
      const params = ctx?.params ? await ctx.params : {};
      const res = await fn(req, params);
      if (res instanceof Response) return res;
      return NextResponse.json(res, { status: okStatus });
    } catch (e) {
      if (e instanceof AppError) {
        return NextResponse.json({ code: e.code, message: e.message, ...e.details }, { status: e.status });
      }
      if (e instanceof ZodError) {
        return NextResponse.json(
          { code: 'INVALID_DATA', message: e.issues[0]?.message ?? 'Dados inválidos.' },
          { status: 400 },
        );
      }
      console.error('[api]', e);
      return NextResponse.json({ code: 'INTERNAL', message: 'Erro interno. Tente novamente.' }, { status: 500 });
    }
  };
}

export class NetworkError extends Error {}

export interface ApiResult<T> { ok: boolean; status: number; data: T }

/** Falhas de rede e respostas 5xx viram NetworkError (o envio é idempotente, então pode ser repetido). */
export async function api<T = any>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<ApiResult<T>> {
  let res: Response;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15_000);
  try {
    res = await fetch(url, {
      method: opts.method ?? 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch {
    throw new NetworkError('network');
  } finally {
    window.clearTimeout(timeout);
  }
  if (res.status >= 500 || res.status === 429) throw new NetworkError(res.status === 429 ? 'rate_limit' : 'server');
  let data: any = null;
  try { data = await res.json(); } catch { /* sem corpo */ }
  return { ok: res.ok, status: res.status, data };
}

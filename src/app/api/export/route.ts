import { api } from '@/lib/http';
import { isDay } from '@/application/validators';
import { buildExport } from './exportHelper';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = api(async (req) => {
  const u = new URL(req.url).searchParams;
  const from = u.get('from'), to = u.get('to');
  return buildExport({ from: isDay(from) ? from : undefined, to: isDay(to) ? to : undefined, block: u.get('block') || undefined });
});

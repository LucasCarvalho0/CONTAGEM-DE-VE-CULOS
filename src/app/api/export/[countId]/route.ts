import { api } from '@/lib/http';
import { buildExport } from '../exportHelper';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = api(async (req, p) => {
  const block = new URL(req.url).searchParams.get('block') || undefined;
  return buildExport({ countId: p.countId, block });
});

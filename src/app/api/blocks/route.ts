import { api } from '@/lib/http';
import { BlockService } from '@/application/services';
import { startBlockSchema } from '@/application/validators';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const POST = api(async (req) => {
  const body = startBlockSchema.parse(await req.json().catch(() => ({})));
  return new BlockService().start(body.blockName);
}, 201);

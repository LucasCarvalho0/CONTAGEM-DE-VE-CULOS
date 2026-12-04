import { api } from '@/lib/http';
import { BlockService } from '@/application/services';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const POST = api(async (_r, p) => new BlockService().finish(p.id));

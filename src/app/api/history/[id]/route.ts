import { api } from '@/lib/http';
import { HistoryService } from '@/application/services';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = api(async (_r, p) => new HistoryService().detail(p.id));

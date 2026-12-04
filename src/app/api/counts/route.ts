import { api } from '@/lib/http';
import { CountService } from '@/application/services';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const POST = api(async () => new CountService().startOrGet(), 201);

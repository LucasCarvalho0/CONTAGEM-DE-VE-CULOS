import { api } from '@/lib/http';
import { VehicleService } from '@/application/services';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const DELETE = api(async (_r, p) => new VehicleService().remove(p.id));

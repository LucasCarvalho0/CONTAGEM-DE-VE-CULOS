import { api } from '@/lib/http';
import { HistoryService } from '@/application/services';
import { isDay } from '@/application/validators';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = api(async (req) => {
  const u = new URL(req.url).searchParams;
  const from = u.get('from'), to = u.get('to');
  return new HistoryService().list({
    from: isDay(from) ? from : undefined, to: isDay(to) ? to : undefined,
    block: u.get('block') || undefined, vin: u.get('vin') || undefined, status: u.get('status') || undefined,
  });
});

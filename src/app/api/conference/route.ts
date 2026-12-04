import { api } from '@/lib/http';
import { ConferenceService } from '@/application/services';
import { conferenceSchema } from '@/application/validators';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const POST = api(async (req) => {
  const body = conferenceSchema.parse(await req.json().catch(() => ({})));
  return new ConferenceService().lookup(body.rawContent);
});

import { api } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = api(async () => new Response(JSON.stringify({ status: 'ok' }), {
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, max-age=0',
  },
}));

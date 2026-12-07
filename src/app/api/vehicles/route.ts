import { api } from '@/lib/http';
import { VehicleService } from '@/application/services';
import { registerVehicleSchema } from '@/application/validators';
import { AppError } from '@/domain/errors';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = api(async (req) => {
  const body = registerVehicleSchema.parse(await req.json().catch(() => ({})));
  const r = await new VehicleService().register(body.rawContent, body.scanSource, body.clientRequestId,
    { countSessionId: body.countSessionId, blockBatchId: body.blockBatchId });
  return NextResponse.json(r, { status: r.replay ? 200 : 201 });
});

export const GET = api(async (req) => {
  const u = new URL(req.url);
  const countId = u.searchParams.get('countId');
  if (!countId) throw new AppError(400, 'INVALID_DATA', 'Informe a contagem.');
  const page = Math.max(1, Number(u.searchParams.get('page') ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(u.searchParams.get('pageSize') ?? 30) || 30));
  return new VehicleService().list({
    countId, page, pageSize,
    blockBatchId: u.searchParams.get('blockBatchId') || undefined,
    blockName: u.searchParams.get('blockName') || undefined,
    q: u.searchParams.get('q') || undefined,
  });
});

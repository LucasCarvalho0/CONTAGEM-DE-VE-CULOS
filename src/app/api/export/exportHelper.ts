import { prisma } from '@/lib/db';
import { AppError } from '@/domain/errors';
import { ExcelExportService, type ExportSession } from '@/infrastructure/excel';
import { fmtDate, fmtTime, fileStamp } from '@/lib/format';
import { dayEnd, dayStart } from '@/application/validators';

export async function buildExport(opts: { countId?: string; from?: string; to?: string; block?: string }) {
  const block = opts.block?.trim().toUpperCase() || undefined;
  const sessions = await prisma.countSession.findMany({
    where: opts.countId
      ? { id: opts.countId }
      : { status: 'COMPLETED', startedAt: { ...(opts.from ? { gte: dayStart(opts.from) } : {}), ...(opts.to ? { lte: dayEnd(opts.to) } : {}) } },
    orderBy: { startedAt: 'asc' },
  });
  if (sessions.length === 0) throw new AppError(404, 'NOT_FOUND', 'Nenhuma contagem encontrada.');
  if (opts.countId && sessions[0].status !== 'COMPLETED') {
    throw new AppError(409, 'COUNT_NOT_FINISHED', 'Encerre a contagem antes de exportar o Excel.');
  }
  const multi = sessions.length > 1 || !opts.countId;
  const ids = sessions.map((s) => s.id);
  const label = (i: number) => `#${String(i + 1).padStart(3, '0')}`;
  const records = await prisma.vehicleRecord.findMany({
    where: { countSessionId: { in: ids }, ...(block ? { blockName: block } : {}) },
    orderBy: [{ countSessionId: 'asc' }, { sequenceNumber: 'asc' }],
  });
  const order = new Map(sessions.map((s, i) => [s.id, i]));
  records.sort((a, b) => (order.get(a.countSessionId)! - order.get(b.countSessionId)!) || a.sequenceNumber - b.sequenceNumber);
  const rows = records.map((r) => {
    const s = sessions[order.get(r.countSessionId)!];
    return { sequence: r.sequenceNumber, block: r.blockName, vin: r.vin, countLabel: label(order.get(r.countSessionId)!), countDate: fmtDate(s.startedAt) };
  });
  const exp: ExportSession[] = sessions.map((s, i) => {
    const counts = new Map<string, number>();
    records.filter((r) => r.countSessionId === s.id).forEach((r) => counts.set(r.blockName, (counts.get(r.blockName) ?? 0) + 1));
    return {
      label: label(i), date: fmtDate(s.startedAt), start: fmtTime(s.startedAt),
      end: s.finishedAt ? fmtTime(s.finishedAt) : '', blocks: [...counts].map(([name, count]) => ({ name, count })),
    };
  });
  const buf = await new ExcelExportService().build({ rows, sessions: exp, multi });
  const name = `Contagem_Veiculos_${fileStamp(sessions[0].startedAt)}.xlsx`;
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  });
}

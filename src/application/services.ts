import { Prisma, type CountSession, type ScanSource } from '@prisma/client';
import { prisma } from '@/lib/db';
import { AppError } from '@/domain/errors';
import { VinExtractionService, VinValidationService } from '@/application/vin';
import { blockNameSchema, dayEnd, dayStart } from '@/application/validators';

type Tx = Prisma.TransactionClient;

const validator = new VinValidationService();
const extractor = new VinExtractionService(validator, {
  suffixFallback: process.env.NEXT_PUBLIC_VIN_SUFFIX_FALLBACK === 'true',
});

const lockCount = (tx: Tx, countId: string) => tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${countId})) IS NULL`;
const lockGlobal = (tx: Tx) => tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('count-create')) IS NULL`;
const lockScanDay = (tx: Tx, day: string) => tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`vehicle-scan:${day}`})) IS NULL`;
const saoPauloDay = (date: Date) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};

export class AuditService {
  static log(
    tx: Tx,
    countSessionId: string,
    action: string,
    extra: { vehicleRecordId?: string; previousData?: unknown; newData?: unknown } = {},
  ) {
    return tx.auditLog.create({
      data: {
        countSessionId,
        action,
        vehicleRecordId: extra.vehicleRecordId,
        previousData: extra.previousData as Prisma.InputJsonValue | undefined,
        newData: extra.newData as Prisma.InputJsonValue | undefined,
      },
    });
  }
}

export const toRec = (r: {
  id: string; vin: string; blockName: string; sequenceNumber: number; scannedAt: Date; scanSource: ScanSource;
}) => ({
  id: r.id, vin: r.vin, blockName: r.blockName, sequenceNumber: r.sequenceNumber,
  scannedAt: r.scannedAt.toISOString(), scanSource: r.scanSource,
});

export class CountService {
  async getActive() {
    const count = await prisma.countSession.findFirst({ where: { status: 'IN_PROGRESS' }, orderBy: { startedAt: 'desc' } });
    return this.snapshot(count);
  }

  async snapshot(count: CountSession | null) {
    if (!count) {
      return { count: null, batch: null, stats: { batchVehicles: 0, total: 0, finishedBlocks: 0 }, summary: [] };
    }
    const [batch, total, finishedBlocks, summary] = await Promise.all([
      prisma.blockBatch.findFirst({ where: { countSessionId: count.id, status: 'IN_PROGRESS' } }),
      prisma.vehicleRecord.count({ where: { countSessionId: count.id } }),
      prisma.blockBatch.count({ where: { countSessionId: count.id, status: 'COMPLETED' } }),
      this.summary(count.id),
    ]);
    const batchVehicles = batch ? await prisma.vehicleRecord.count({ where: { blockBatchId: batch.id } }) : 0;
    return {
      count: { id: count.id, status: count.status, startedAt: count.startedAt.toISOString() },
      batch: batch && { id: batch.id, blockName: batch.blockName, startedAt: batch.startedAt.toISOString() },
      stats: { batchVehicles, total, finishedBlocks },
      summary,
    };
  }

  async summary(countId: string) {
    const groups = await prisma.vehicleRecord.groupBy({
      by: ['blockName'],
      where: { countSessionId: countId },
      _count: { _all: true },
      _min: { sequenceNumber: true },
      orderBy: { _min: { sequenceNumber: 'asc' } },
    });
    return groups.map((g) => ({ blockName: g.blockName, count: g._count._all }));
  }

  async detail(id: string) {
    const count = await prisma.countSession.findUnique({
      where: { id },
      include: { batches: { orderBy: { startedAt: 'asc' }, include: { _count: { select: { records: true } } } } },
    });
    if (!count) throw new AppError(404, 'NOT_FOUND', 'Contagem não encontrada.');
    const summary = await this.summary(id);
    const total = summary.reduce((s, b) => s + b.count, 0);
    return {
      id: count.id, status: count.status,
      startedAt: count.startedAt.toISOString(), finishedAt: count.finishedAt?.toISOString() ?? null,
      total, distinctBlocks: summary.length, summary,
      batches: count.batches.map((b) => ({
        id: b.id, blockName: b.blockName, status: b.status,
        startedAt: b.startedAt.toISOString(), finishedAt: b.finishedAt?.toISOString() ?? null,
        vehicles: b._count.records,
      })),
    };
  }

  async startOrGet() {
    const active = await prisma.countSession.findFirst({ where: { status: 'IN_PROGRESS' } });
    if (active) return { created: false, ...(await this.snapshot(active)) };
    const created = await prisma.$transaction(async (tx) => {
      await lockGlobal(tx);
      const again = await tx.countSession.findFirst({ where: { status: 'IN_PROGRESS' } });
      if (again) return again;
      const c = await tx.countSession.create({ data: {} });
      await AuditService.log(tx, c.id, 'COUNT_STARTED', { newData: { id: c.id } });
      return c;
    });
    return { created: true, ...(await this.snapshot(created)) };
  }

  async finish(id: string) {
    await prisma.$transaction(async (tx) => {
      await lockCount(tx, id);
      const count = await tx.countSession.findUnique({ where: { id } });
      if (!count) throw new AppError(404, 'NOT_FOUND', 'Contagem não encontrada.');
      if (count.status === 'COMPLETED') return;
      const now = new Date();
      const batch = await tx.blockBatch.findFirst({ where: { countSessionId: id, status: 'IN_PROGRESS' } });
      if (batch) {
        await tx.blockBatch.update({ where: { id: batch.id }, data: { status: 'COMPLETED', finishedAt: now } });
        await AuditService.log(tx, id, 'BLOCK_FINISHED', { newData: { batchId: batch.id, blockName: batch.blockName } });
      }
      await tx.countSession.update({ where: { id }, data: { status: 'COMPLETED', finishedAt: now } });
      await AuditService.log(tx, id, 'COUNT_FINISHED', { newData: { finishedAt: now.toISOString() } });
    });
    return this.detail(id);
  }
}

export class BlockService {
  private counts = new CountService();

  async start(rawName: string) {
    const blockName = blockNameSchema.parse(rawName);
    const count = await prisma.$transaction(async (tx) => {
      await lockGlobal(tx);
      let c = await tx.countSession.findFirst({ where: { status: 'IN_PROGRESS' } });
      if (!c) {
        c = await tx.countSession.create({ data: {} });
        await AuditService.log(tx, c.id, 'COUNT_STARTED', { newData: { id: c.id } });
      }
      const open = await tx.blockBatch.findFirst({ where: { countSessionId: c.id, status: 'IN_PROGRESS' } });
      if (open) {
        throw new AppError(409, 'BLOCK_ALREADY_ACTIVE', `O bloco ${open.blockName} ainda está em andamento.`);
      }
      const batch = await tx.blockBatch.create({ data: { countSessionId: c.id, blockName } });
      await AuditService.log(tx, c.id, 'BLOCK_STARTED', { newData: { batchId: batch.id, blockName } });
      return c;
    });
    return this.counts.snapshot(count);
  }

  async get(id: string) {
    const b = await prisma.blockBatch.findUnique({ where: { id }, include: { _count: { select: { records: true } } } });
    if (!b) throw new AppError(404, 'NOT_FOUND', 'Bloco não encontrado.');
    return {
      id: b.id, countSessionId: b.countSessionId, blockName: b.blockName, status: b.status,
      startedAt: b.startedAt.toISOString(), finishedAt: b.finishedAt?.toISOString() ?? null, vehicles: b._count.records,
    };
  }

  async finish(id: string) {
    const batch = await prisma.blockBatch.findUnique({ where: { id } });
    if (!batch) throw new AppError(404, 'NOT_FOUND', 'Bloco não encontrado.');
    await prisma.$transaction(async (tx) => {
      await lockCount(tx, batch.countSessionId);
      const fresh = await tx.blockBatch.findUnique({ where: { id } });
      if (!fresh) throw new AppError(404, 'NOT_FOUND', 'Bloco não encontrado.');
      if (fresh.status === 'COMPLETED') return;
      await tx.blockBatch.update({ where: { id }, data: { status: 'COMPLETED', finishedAt: new Date() } });
      const n = await tx.vehicleRecord.count({ where: { blockBatchId: id } });
      await AuditService.log(tx, batch.countSessionId, 'BLOCK_FINISHED', {
        newData: { batchId: id, blockName: batch.blockName, vehicles: n },
      });
    });
    const count = await prisma.countSession.findUnique({ where: { id: batch.countSessionId } });
    return this.counts.snapshot(count);
  }
}

export class VehicleService {
  async register(
    rawContent: string,
    scanSource: ScanSource,
    clientRequestId?: string,
    context?: { countSessionId: string; blockBatchId: string },
  ) {
    const ex = extractor.extract(rawContent);
    if (!ex.ok) throw new AppError(400, ex.code, ex.message);
    const vin = ex.vin;

    const active = context
      ? { id: context.countSessionId }
      : await prisma.countSession.findFirst({ where: { status: 'IN_PROGRESS' } });
    if (!active) throw new AppError(409, 'NO_ACTIVE_COUNT', 'Não há contagem em andamento. Inicie um bloco.');

    try {
      return await prisma.$transaction(async (tx) => {
        await lockCount(tx, active.id);

        if (clientRequestId) {
          const replay = await tx.vehicleRecord.findUnique({ where: { clientRequestId } });
          if (replay) {
            if (replay.countSessionId !== active.id || replay.vin !== vin || (context && replay.blockBatchId !== context.blockBatchId)) {
              throw new AppError(409, 'IDEMPOTENCY_KEY_REUSED', 'Esta leitura já foi enviada com dados diferentes.');
            }
            return { record: toRec(replay), replay: true };
          }
        }
        const count = await tx.countSession.findUnique({ where: { id: active.id } });
        if (!count || count.status !== 'IN_PROGRESS') {
          throw new AppError(409, 'COUNT_FINISHED', 'A contagem foi encerrada. Não é possível registrar.');
        }
        const batch = context
          ? await tx.blockBatch.findFirst({ where: { id: context.blockBatchId, countSessionId: count.id, status: 'IN_PROGRESS' } })
          : await tx.blockBatch.findFirst({ where: { countSessionId: count.id, status: 'IN_PROGRESS' } });
        if (!batch) throw new AppError(409, 'NO_ACTIVE_BLOCK', 'Não há bloco ativo. Informe e inicie um bloco.');

        let scannedAt = new Date();
        let scanDay = saoPauloDay(scannedAt);
        while (true) {
          await lockScanDay(tx, scanDay);
          scannedAt = new Date();
          const currentDay = saoPauloDay(scannedAt);
          if (currentDay === scanDay) break;
          scanDay = currentDay;
        }

        const dup = await tx.vehicleRecord.findFirst({
          where: {
            vin,
            OR: [
              { countSessionId: count.id },
              { scannedAt: { gte: dayStart(scanDay), lte: dayEnd(scanDay) } },
            ],
          },
          orderBy: { scannedAt: 'asc' },
        });
        if (dup) throw new AppError(409, 'DUPLICATE', 'Este chassi já foi contabilizado nesta data.', { existing: toRec(dup) });

        const total = await tx.vehicleRecord.count({ where: { countSessionId: count.id } });
        const rec = await tx.vehicleRecord.create({
          data: {
            countSessionId: count.id, blockBatchId: batch.id, vin, blockName: batch.blockName,
            sequenceNumber: total + 1, scanSource, clientRequestId, scannedAt,
          },
        });
        await AuditService.log(tx, count.id, 'VEHICLE_REGISTERED', { vehicleRecordId: rec.id, newData: toRec(rec) });
        return { record: toRec(rec), replay: false };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        if (clientRequestId) {
          const replay = await prisma.vehicleRecord.findUnique({ where: { clientRequestId } });
          if (replay) {
            if (replay.countSessionId === active.id && replay.vin === vin && (!context || replay.blockBatchId === context.blockBatchId)) {
              return { record: toRec(replay), replay: true };
            }
            throw new AppError(409, 'IDEMPOTENCY_KEY_REUSED', 'Esta leitura já foi enviada com dados diferentes.');
          }
        }
        const dup = await prisma.vehicleRecord.findUnique({ where: { countSessionId_vin: { countSessionId: active.id, vin } } });
        if (dup) throw new AppError(409, 'DUPLICATE', 'Este veículo já foi contabilizado nesta contagem.', { existing: toRec(dup) });
      }
      throw e;
    }
  }

  async list(p: { countId: string; blockBatchId?: string; blockName?: string; q?: string; page: number; pageSize: number }) {
    const where: Prisma.VehicleRecordWhereInput = {
      countSessionId: p.countId,
      ...(p.blockBatchId ? { blockBatchId: p.blockBatchId } : {}),
      ...(p.blockName ? { blockName: p.blockName.trim().toUpperCase() } : {}),
      ...(p.q ? { vin: { contains: p.q.toUpperCase().replace(/[^A-Z0-9]/g, '') } } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.vehicleRecord.findMany({
        where, orderBy: { sequenceNumber: 'desc' }, skip: (p.page - 1) * p.pageSize, take: p.pageSize,
      }),
      prisma.vehicleRecord.count({ where }),
    ]);
    return { items: items.map(toRec), total, page: p.page, pageSize: p.pageSize };
  }

  async remove(id: string) {
    const rec = await prisma.vehicleRecord.findUnique({ where: { id } });
    if (!rec) throw new AppError(404, 'NOT_FOUND', 'Registro não encontrado.');
    await prisma.$transaction(async (tx) => {
      await lockCount(tx, rec.countSessionId);
      const count = await tx.countSession.findUnique({ where: { id: rec.countSessionId } });
      if (count?.status !== 'IN_PROGRESS') {
        throw new AppError(409, 'COUNT_FINISHED', 'Contagens encerradas não podem ser alteradas.');
      }
      const fresh = await tx.vehicleRecord.findUnique({ where: { id } });
      if (!fresh) throw new AppError(404, 'NOT_FOUND', 'Registro não encontrado.');
      await tx.vehicleRecord.delete({ where: { id } });
      await tx.$executeRaw`UPDATE "VehicleRecord" SET "sequenceNumber" = "sequenceNumber" - 1
        WHERE "countSessionId" = ${fresh.countSessionId} AND "sequenceNumber" > ${fresh.sequenceNumber}`;
      await AuditService.log(tx, fresh.countSessionId, 'VEHICLE_DELETED', {
        vehicleRecordId: fresh.id, previousData: toRec(fresh),
      });
    });
    return { deleted: true };
  }
}

export class ConferenceService {
  async lookup(rawContent: string) {
    const ex = extractor.extract(rawContent);
    if (!ex.ok) throw new AppError(400, ex.code, ex.message);
    const records = await prisma.vehicleRecord.findMany({
      where: { vin: ex.vin },
      orderBy: { scannedAt: 'desc' },
      include: { countSession: { select: { id: true, status: true, startedAt: true } } },
    });
    const list = records.map((r) => ({
      ...toRec(r),
      countId: r.countSession.id,
      countStatus: r.countSession.status,
      countStartedAt: r.countSession.startedAt.toISOString(),
    }));
    const current = list.find((r) => r.countStatus === 'IN_PROGRESS') ?? null;
    return {
      vin: ex.vin,
      status: current ? 'COUNTED' : list.length ? 'HISTORY' : 'NOT_FOUND',
      current,
      last: list[0] ?? null,
      records: list,
    };
  }
}

export class HistoryService {
  private counts = new CountService();

  async list(f: { from?: string; to?: string; block?: string; vin?: string; status?: string }) {
    const where: Prisma.CountSessionWhereInput = {
      ...(f.from || f.to ? { startedAt: { ...(f.from ? { gte: dayStart(f.from) } : {}), ...(f.to ? { lte: dayEnd(f.to) } : {}) } } : {}),
      ...(f.status === 'IN_PROGRESS' || f.status === 'COMPLETED' ? { status: f.status } : {}),
      ...(f.block || f.vin
        ? {
            records: {
              some: {
                ...(f.block ? { blockName: f.block.trim().toUpperCase() } : {}),
                ...(f.vin ? { vin: { contains: f.vin.toUpperCase().replace(/[^A-Z0-9]/g, '') } } : {}),
              },
            },
          }
        : {}),
    };
    const sessions = await prisma.countSession.findMany({ where, orderBy: { startedAt: 'desc' }, take: 100 });
    const ids = sessions.map((s) => s.id);
    const groups = await prisma.vehicleRecord.groupBy({
      by: ['countSessionId', 'blockName'], where: { countSessionId: { in: ids } }, _count: { _all: true },
    });
    return sessions.map((s) => {
      const g = groups.filter((x) => x.countSessionId === s.id);
      return {
        id: s.id, status: s.status, startedAt: s.startedAt.toISOString(), finishedAt: s.finishedAt?.toISOString() ?? null,
        vehicles: g.reduce((n, x) => n + x._count._all, 0), blocks: g.length,
      };
    });
  }

  detail(id: string) {
    return this.counts.detail(id);
  }
}

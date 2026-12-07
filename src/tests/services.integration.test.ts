// Requer um PostgreSQL de testes: defina TEST_DATABASE_URL (com schema aplicado) para executar.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const run = !!process.env.TEST_DATABASE_URL;
const vin = (n: number) => `94DFCAP15VB2035${String(n).padStart(2, '0')}`;

describe.skipIf(!run)('serviços (banco real)', () => {
  let S: typeof import('@/application/services');
  let prisma: typeof import('@/lib/db').prisma;
  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.DIRECT_URL = process.env.TEST_DATABASE_URL;
    S = await import('@/application/services');
    prisma = (await import('@/lib/db')).prisma;
  });
  beforeEach(async () => {
    await prisma.auditLog.deleteMany(); await prisma.vehicleRecord.deleteMany();
    await prisma.blockBatch.deleteMany(); await prisma.countSession.deleteMany();
  });

  it('exige bloco ativo para registrar', async () => {
    await expect(new S.VehicleService().register(vin(1), 'CAMERA')).rejects.toMatchObject({ status: 409 });
  });

  it('numeração contínua, duplicidade entre blocos e retorno a bloco anterior', async () => {
    const b = new S.BlockService(), v = new S.VehicleService();
    let st = await b.start(' bl 10 ');
    expect(st.batch?.blockName).toBe('BL 10');
    await v.register(vin(1), 'INDUSTRIAL_SCANNER');
    await v.register(vin(2), 'CAMERA');
    await expect(b.start('BL 11')).rejects.toMatchObject({ code: 'BLOCK_ALREADY_ACTIVE' });
    await b.finish(st.batch!.id);
    st = await b.start('BL 10A');
    const r3 = await v.register(vin(3), 'CAMERA');
    expect(r3.record.sequenceNumber).toBe(3);
    await expect(v.register(vin(1), 'CAMERA')).rejects.toMatchObject({ status: 409, code: 'DUPLICATE' });
    await b.finish(st.batch!.id);
    st = await b.start('BL 10'); // novo lote do bloco anterior
    expect((await v.register(vin(4), 'CAMERA')).record.sequenceNumber).toBe(4);
  });

  it('leituras simultâneas do mesmo VIN geram um único registro', async () => {
    await new S.BlockService().start('BL 1');
    const v = new S.VehicleService();
    const res = await Promise.allSettled(Array.from({ length: 6 }, () => v.register(vin(9), 'CAMERA')));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.vehicleRecord.count()).toBe(1);
  });

  it('idempotência: reenvio com o mesmo clientRequestId não duplica', async () => {
    await new S.BlockService().start('BL 1');
    const v = new S.VehicleService();
    await v.register(vin(5), 'CAMERA', 'req-12345678');
    const again = await v.register(vin(5), 'CAMERA', 'req-12345678');
    expect(again.replay).toBe(true);
    expect(await prisma.vehicleRecord.count()).toBe(1);
  });

  it('exclusão renumera, libera o VIN e audita', async () => {
    const st = await new S.BlockService().start('BL 1');
    const v = new S.VehicleService();
    const a = await v.register(vin(1), 'CAMERA'); await v.register(vin(2), 'CAMERA'); await v.register(vin(3), 'CAMERA');
    await v.remove(a.record.id);
    const list = await v.list({ countId: st.count!.id, page: 1, pageSize: 10 });
    expect(list.items.map((i) => i.sequenceNumber).sort()).toEqual([1, 2]);
    expect((await v.register(vin(1), 'CAMERA')).record.sequenceNumber).toBe(3);
    expect(await prisma.auditLog.count({ where: { action: 'VEHICLE_DELETED' } })).toBe(1);
  });

  it('contagem encerrada bloqueia leitura e exclusão; conferência não altera dados', async () => {
    const st = await new S.BlockService().start('BL 1');
    const v = new S.VehicleService();
    const r = await v.register(vin(1), 'CAMERA');
    const before = await prisma.vehicleRecord.count();
    const conf = await new S.ConferenceService().lookup(vin(1));
    expect(conf.status).toBe('COUNTED');
    expect(await prisma.vehicleRecord.count()).toBe(before);
    await new S.CountService().finish(st.count!.id);
    await expect(v.register(vin(2), 'CAMERA')).rejects.toMatchObject({ status: 409 });
    await expect(v.remove(r.record.id)).rejects.toMatchObject({ code: 'COUNT_FINISHED' });
    expect((await new S.ConferenceService().lookup(vin(1))).status).toBe('HISTORY');
  });

  it('impede repetir o VIN no mesmo dia, mas aceita em outro dia', async () => {
    const b = new S.BlockService(), v = new S.VehicleService(), c = new S.CountService();
    const st = await b.start('BL 1');
    const first = await v.register(vin(1), 'CAMERA');
    await c.finish(st.count!.id);
    await b.start('BL 1');
    await expect(v.register(vin(1), 'CAMERA')).rejects.toMatchObject({ status: 409, code: 'DUPLICATE' });
    await prisma.vehicleRecord.update({
      where: { id: first.record.id }, data: { scannedAt: new Date(Date.now() - 48 * 60 * 60 * 1000) },
    });
    expect((await v.register(vin(1), 'CAMERA')).record.sequenceNumber).toBe(1);
  });
});

'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Download, Flag, History, Play, Search, Trash2, Wifi, WifiOff, XCircle } from 'lucide-react';
import ScanField from '@/components/scanner/ScanField';
import Modal from '@/components/ui/Modal';
import { api, NetworkError } from '@/lib/client';
import { fmtDate, fmtHM, fmtTime, duration } from '@/lib/format';
import { queue } from '@/lib/offline';
import { beep, buzz } from '@/lib/feedback';
import { extractVin } from '@/application/vin';
import type { ActiveState, CountDetail, PendingScan, Rec, ScanSource } from '@/types';

const PAGE = 30;

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  if (!now) return <span>&nbsp;</span>;
  return <span>{fmtDate(now)} · {fmtTime(now)}</span>;
}

export default function CountPage() {
  const [state, setState] = useState<ActiveState | null>(null);
  const [resumed, setResumed] = useState(false);
  const [blockInput, setBlockInput] = useState('');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [ok, setOk] = useState<Rec | null>(null);
  const [dup, setDup] = useState<Rec | null>(null);
  const [fail, setFail] = useState('');
  const [lastVin, setLastVin] = useState('');
  const [pending, setPending] = useState<PendingScan[]>([]);
  const [conn, setConn] = useState<'checking' | 'online' | 'offline'>('checking');
  const [scope, setScope] = useState<'batch' | 'all'>('batch');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Rec[]>([]);
  const [cameraRecents, setCameraRecents] = useState<Rec[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [finishModal, setFinishModal] = useState(false);
  const [endModal, setEndModal] = useState(false);
  const [delTarget, setDelTarget] = useState<Rec | null>(null);
  const [completed, setCompleted] = useState<CountDetail | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [scanRequests, setScanRequests] = useState(0);
  const scanWorking = scanRequests > 0;
  const syncing = useRef(false);
  const connectionCheckId = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const r = await api<ActiveState>('/api/counts/active');
      if (r.ok) setState(r.data);
    } catch { /* disponibilidade do banco não define a conexão com a internet */ }
  }, []);

  const refreshQueue = useCallback(async () => { try { setPending(await queue.all()); } catch { /* IndexedDB indisponível */ } }, []);

  const send = (p: PendingScan & { countSessionId: string; blockBatchId: string }) =>
    api<{ record: Rec } & { existing?: Rec; message?: string; code?: string }>('/api/vehicles', { method: 'POST', body: p });

  const sync = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      const list = (await queue.all()).filter((p) => p.status === 'pending');
      for (const p of list) {
        if (!p.countSessionId || !p.blockBatchId) {
          await queue.put({ ...p, status: 'rejected', reason: 'Leitura antiga sem identificação do bloco. Confira o chassi antes de continuar.' });
          continue;
        }
        try {
          const r = await send(p as PendingScan & { countSessionId: string; blockBatchId: string });
          if (r.ok) await queue.remove(p.clientRequestId);
          else if (r.status === 409 && r.data?.code === 'DUPLICATE' && r.data.existing) {
            await queue.remove(p.clientRequestId);
            setDup(r.data.existing);
          }
          else await queue.put({ ...p, status: 'rejected', reason: r.data?.message ?? 'Rejeitado pelo servidor.' });
        } catch { break; }
      }
    } finally {
      syncing.current = false;
      await refreshQueue();
      await refresh();
    }
  }, [refresh, refreshQueue]);

  useEffect(() => {
    const checkConnection = async () => {
      const id = ++connectionCheckId.current;
      if (!navigator.onLine) { setConn('offline'); return; }

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch('/api/health', { cache: 'no-store', signal: controller.signal });
        if (id === connectionCheckId.current) setConn(response.ok ? 'online' : 'offline');
      } catch {
        if (id === connectionCheckId.current) setConn('offline');
      } finally {
        window.clearTimeout(timeout);
      }
    };

    refresh(); refreshQueue();
    checkConnection();
    const on = () => { checkConnection(); sync(); };
    const off = () => { connectionCheckId.current++; setConn('offline'); };
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const queueTimer = setInterval(() => { refreshQueue(); sync(); }, 8000);
    const connectionTimer = setInterval(checkConnection, 15000);
    return () => {
      connectionCheckId.current++;
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      clearInterval(queueTimer);
      clearInterval(connectionTimer);
    };
  }, [refresh, refreshQueue, sync]);

  // lista paginada
  const countId = state?.count?.id; const batchId = state?.batch?.id; const totalAll = state?.stats.total ?? 0;
  const loadList = useCallback(async (pg: number, append: boolean) => {
    if (!countId) { setItems([]); setTotal(0); return; }
    const u = new URLSearchParams({ countId, page: String(pg), pageSize: String(PAGE) });
    if (scope === 'batch' && batchId) u.set('blockBatchId', batchId);
    if (q.trim()) u.set('q', q.trim());
    try {
      const r = await api<{ items: Rec[]; total: number }>(`/api/vehicles?${u}`);
      if (r.ok) { setItems((prev) => (append ? [...prev, ...r.data.items] : r.data.items)); setTotal(r.data.total); setPage(pg); }
    } catch { /* offline */ }
  }, [countId, batchId, scope, q]);
  useEffect(() => { loadList(1, false); }, [loadList, totalAll]);

  async function startBlock() {
    setError(''); setStarting(true);
    if (pending.length > 0) {
      setError('Resolva as leituras pendentes ou rejeitadas antes de iniciar outro bloco.');
      setStarting(false);
      return;
    }
    try {
      const r = await api<ActiveState & { message?: string }>('/api/blocks', { method: 'POST', body: { blockName: blockInput } });
      if (r.ok) { setState(r.data); setBlockInput(''); setResumed(true); setCompleted(null); setFocusSignal((n) => n + 1); }
      else setError(r.data?.message ?? 'Não foi possível iniciar o bloco.');
    } catch { setError('Sem conexão. Tente novamente.'); }
    setStarting(false);
  }

  const handleScan = useCallback(async (raw: string, scanSource: ScanSource) => {
    setFail(''); setDup(null); setOk(null);
    const ex = extractVin(raw);
    if (!ex.ok) { setOk(null); setFail(ex.message); beep('err'); buzz([200, 100, 200]); return; }
    const count = state?.count;
    const batch = state?.batch;
    if (!count || !batch) {
      setFail('Contagem ou bloco não identificado. Atualize a tela antes de ler.'); beep('err'); return;
    }
    const countSessionId = count.id;
    const blockBatchId = batch.id;
    const clientRequestId = crypto.randomUUID();
    const pendingScan: PendingScan & { countSessionId: string; blockBatchId: string } = {
      clientRequestId, rawContent: raw, vin: ex.vin, scanSource, countSessionId, blockBatchId, blockName: batch.blockName,
      createdAt: Date.now(), status: 'pending',
    };
    setScanRequests((n) => n + 1);
    let stored = false;
    try {
      try {
        await queue.put(pendingScan);
        stored = true;
        await refreshQueue();
      } catch {
        setOk(null); setFail('Não foi possível salvar a leitura neste aparelho. O chassi não foi enviado; tente ler novamente.');
        beep('err');
        return;
      }
      const r = await send(pendingScan);
      if (r.ok) {
        await queue.remove(clientRequestId);
        setOk(r.data.record); setLastVin(r.data.record.vin);
        if (scanSource === 'CAMERA') setCameraRecents((prev) => [r.data.record, ...prev.filter((item) => item.id !== r.data.record.id)].slice(0, 8));
        beep('ok'); buzz();
        refresh();
      } else if (r.status === 409 && r.data?.code === 'DUPLICATE' && r.data.existing) {
        await queue.remove(clientRequestId);
        setOk(null); setDup(r.data.existing); beep('err'); buzz([200, 100, 200]);
      } else {
        await queue.put({ ...pendingScan, status: 'rejected', reason: r.data?.message ?? 'Rejeitado pelo servidor.' });
        setOk(null); setFail(r.data?.message ?? 'Leitura preservada para conferência; não foi registrada.'); beep('err');
      }
    } catch (e) {
      if (stored && e instanceof NetworkError) {
        setOk(null); setLastVin(ex.vin); setFail('Leitura salva neste aparelho; aguardando conexão para registrar.');
      } else if (stored) {
        setOk(null); setFail('Leitura preservada neste aparelho; aguardando conferência.');
      } else setFail('Erro ao salvar a leitura neste aparelho. Tente ler novamente.');
    } finally {
      setScanRequests((n) => Math.max(0, n - 1));
      refreshQueue();
      setFocusSignal((n) => n + 1);
    }
  }, [refresh, refreshQueue, state?.count?.id, state?.batch?.id]);

  async function finishBlock() {
    if (!state?.batch) return;
    setBusy(true);
    const r = await api<ActiveState>(`/api/blocks/${state.batch.id}/finish`, { method: 'POST' }).catch(() => null);
    setBusy(false);
    if (r?.ok) { setState(r.data); setFinishModal(false); setFail(''); setOk(null); }
    else setError(r?.data ? (r.data as any).message : 'Sem conexão.');
  }

  async function endCount() {
    if (!state?.count) return;
    setBusy(true);
    const r = await api<CountDetail>(`/api/counts/${state.count.id}/finish`, { method: 'POST' }).catch(() => null);
    setBusy(false);
    if (r?.ok) { setCompleted(r.data); setEndModal(false); setFinishModal(false); refresh(); }
    else setError(r?.data ? (r.data as any).message : 'Sem conexão.');
  }

  async function confirmDelete() {
    if (!delTarget) return;
    const r = await api(`/api/vehicles/${delTarget.id}`, { method: 'DELETE' }).catch(() => null);
    if (r?.ok) { setDelTarget(null); setOk(null); await refresh(); }
    else setFail((r?.data as any)?.message ?? 'Não foi possível excluir.');
  }

  const pendingOnly = pending.filter((p) => p.status === 'pending');
  const rejected = pending.filter((p) => p.status === 'rejected');
  const hasPending = pendingOnly.length > 0;
  const hasUnresolvedScans = pending.length > 0 || scanWorking;
  const hasCount = !!state?.count;
  const showResume = hasCount && !resumed && !completed;
  const showBlockForm = !completed && !showResume && !state?.batch;
  const showScan = !completed && !showResume && !!state?.batch;

  const connLabel = { checking: 'Verificando conexão', online: 'Conectado', offline: 'Sem conexão com a internet' }[conn];
  const status = (
    <div aria-live="polite" className="mx-auto w-full max-w-xl space-y-3 p-3 text-center min-[400px]:p-4">
      {scanWorking && <p className="rounded-xl bg-blue-700 p-2 text-sm font-bold">Gravando o chassi...</p>}
      {dup && <p className="break-words rounded-xl bg-orange-600 p-2 text-sm font-bold">Já registrado: {dup.vin} · Nº {dup.sequenceNumber}</p>}
      {fail && <p role="alert" className="break-words rounded-xl bg-red-700 p-2 text-sm font-bold">{fail}</p>}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-white p-3 text-left shadow-sm min-[400px]:p-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Coleta por QR Code</p>
          <p className="text-sm font-extrabold text-navy min-[400px]:text-base">Total coletado neste bloco</p>
          {!scanWorking && !dup && !fail && <p className="text-xs font-semibold text-emerald-800">Pronto para a próxima leitura</p>}
        </div>
        <span className="flex h-12 min-w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 px-3 text-2xl font-black text-emerald-800 min-[400px]:h-14 min-[400px]:text-3xl">
          {state?.stats.batchVehicles ?? 0}
        </span>
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
          <h2 className="text-sm font-extrabold text-navy min-[400px]:text-base">Chassis coletados</h2>
          <span className="text-xs font-semibold text-muted">{cameraRecents.length ? 'Mais recentes' : 'Aguardando leitura'}</span>
        </div>
        {cameraRecents.length ? (
          <ol className="divide-y divide-slate-100">
            {cameraRecents.map((record) => (
              <li key={record.id} className="flex min-w-0 items-center gap-3 px-3 py-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-black text-blue-800">{record.sequenceNumber}</span>
                <span className="min-w-0 flex-1 break-all font-mono text-sm font-bold text-slate-800 min-[400px]:text-base">{record.vin}</span>
                <CheckCircle2 className="shrink-0 text-emerald-600" size={19} aria-label="Registrado" />
              </li>
            ))}
          </ol>
        ) : <p className="px-3 py-4 text-center text-sm text-muted">Os chassis lidos aparecerão numerados aqui.</p>}
      </div>
      <p className="pb-1 text-center text-xs text-muted">Feche a câmera no X para voltar à contagem.</p>
    </div>
  );

  return (
    <>
      <section className="card space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs min-[360px]:text-sm text-muted">
          <Clock />
          <span className={`flex items-center gap-1 font-semibold ${conn === 'online' ? 'text-ok' : conn === 'offline' ? 'text-err' : 'text-muted'}`}>
            {conn === 'offline' ? <WifiOff size={16} /> : <Wifi size={16} />} {connLabel}
          </span>
        </div>
        <h1 className="break-words text-xl font-extrabold text-navy min-[400px]:text-2xl">CONTAGEM DE VEÍCULOS</h1>
        <p className="break-words font-semibold">{completed ? 'Contagem finalizada' : hasCount ? 'Contagem em andamento' : 'Nenhuma contagem em andamento'}</p>
        <div className="grid grid-cols-3 gap-1 pt-2 text-center min-[360px]:gap-2">
          <div className="min-w-0 rounded-xl bg-soft p-2"><p className="break-words text-xs text-muted">Bloco atual</p><p className="break-all text-base font-extrabold text-navy min-[400px]:text-lg">{state?.batch?.blockName ?? '—'}</p></div>
          <div className="min-w-0 rounded-xl bg-soft p-2"><p className="break-words text-xs text-muted">Neste bloco</p><p className="text-base font-extrabold text-navy min-[400px]:text-lg">{state?.stats.batchVehicles ?? 0}</p></div>
          <div className="min-w-0 rounded-xl bg-soft p-2"><p className="break-words text-xs text-muted">Total geral</p><p className="text-base font-extrabold text-navy min-[400px]:text-lg">{state?.stats.total ?? 0}</p></div>
        </div>
        <p className="pt-1 text-sm text-muted">Blocos finalizados: <b>{state?.stats.finishedBlocks ?? 0}</b></p>
      </section>

      {(hasPending || rejected.length > 0) && (
        <section className="card space-y-2 border-accent">
          {hasPending && <p className="font-semibold text-accentDark">{pendingOnly.length} leitura(s) pendente(s) de sincronização. Ainda não estão registradas.</p>}
          {rejected.map((r) => (
            <div key={r.clientRequestId} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50 p-2 text-sm">
              <span className="min-w-0 flex-1 break-words"><b>{r.vin}</b> · Bloco {r.blockName ?? 'não identificado'} · rejeitado: {r.reason}</span>
              <button className="btn-ghost min-h-[40px] shrink-0 px-3" onClick={async () => { await queue.remove(r.clientRequestId); refreshQueue(); }}>Remover após conferência</button>
            </div>
          ))}
        </section>
      )}

      {showResume && state?.count && (
        <section className="card space-y-3">
          <h2 className="text-lg font-extrabold text-navy">Existe uma contagem em andamento.</h2>
          <p>Bloco ativo: <b>{state.batch?.blockName ?? 'nenhum'}</b> · Veículos registrados: <b>{state.stats.total}</b></p>
          <button className="btn-primary w-full" onClick={() => setResumed(true)}>CONTINUAR CONTAGEM</button>
        </section>
      )}

      {showBlockForm && (
        <section className="card space-y-3">
          <h2 className="text-lg font-extrabold text-navy">Identificação do bloco</h2>
          <div>
            <label className="label" htmlFor="block">Informe o bloco</label>
            <input id="block" className="input uppercase" placeholder="Ex.: BL 10" value={blockInput} maxLength={20}
              onChange={(e) => setBlockInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && blockInput.trim() && startBlock()} />
          </div>
          {error && <p className="font-semibold text-err">{error}</p>}
          <button className="btn-accent w-full" disabled={!blockInput.trim() || starting || hasUnresolvedScans} onClick={startBlock}>
            <Play size={20} /> {starting ? 'INICIANDO…' : 'INICIAR BLOCO'}
          </button>
          {hasCount && (
            <button className="btn-danger w-full" onClick={() => setEndModal(true)}><Flag size={20} /> ENCERRAR CONTAGEM</button>
          )}
        </section>
      )}

      {showScan && state?.batch && (
        <>
          <section className="card space-y-3">
            <h2 className="text-lg font-extrabold text-navy">Leitura do chassi</h2>
            <p className="text-sm text-muted">Bloco ativo: <b className="text-navy">{state.batch.blockName}</b> · iniciado às {fmtHM(state.batch.startedAt)}</p>
            <ScanField disabled={busy || finishModal || endModal} onScan={handleScan} continuousCamera statusSlot={status} focusSignal={focusSignal}
              onCameraOpen={() => setCameraRecents(items.filter((record) => record.blockName === state.batch?.blockName).slice(0, 8))} />
            <p className="text-sm text-muted">Último VIN: <b className="text-slate-800">{lastVin || '—'}</b></p>
            {fail && (
              <div role="alert" className="flex gap-2 rounded-xl bg-red-50 p-3 font-semibold text-err"><XCircle /> {fail}</div>
            )}
            {ok && (
              <div role="status" className="rounded-xl bg-ok p-4 text-white">
                <p className="flex min-w-0 items-start gap-2 break-words text-base font-extrabold min-[400px]:text-lg"><CheckCircle2 className="mt-0.5 shrink-0" /> CHASSI REGISTRADO COM SUCESSO</p>
                <p>Chassi: <b>{ok.vin}</b></p><p>Bloco: <b>{ok.blockName}</b></p>
                <p>Registro: <b>Nº {ok.sequenceNumber}</b> · Horário: <b>{fmtTime(ok.scannedAt)}</b></p>
              </div>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button className="btn-accent" onClick={() => setFinishModal(true)}><Flag size={20} /> FINALIZAR BLOCO</button>
              <button className="btn-danger" onClick={() => setEndModal(true)}>ENCERRAR CONTAGEM</button>
            </div>
          </section>

          <section className="space-y-3">
            <div className="card flex flex-wrap items-center justify-between gap-2 py-2.5">
              <h2 className="text-base font-extrabold text-navy min-[400px]:text-lg">Chassis coletados</h2>
              <span className="rounded-full bg-soft px-3 py-1 text-sm font-extrabold text-brand">{total} {scope === 'batch' ? 'no bloco' : 'na contagem'}</span>
            </div>
            <div className="flex gap-2">
              <button aria-pressed={scope === 'batch'} className="btn-ghost flex-1 px-2 text-sm min-[400px]:text-base" onClick={() => setScope('batch')}>Bloco atual</button>
              <button aria-pressed={scope === 'all'} className="btn-ghost flex-1 px-2 text-sm min-[400px]:text-base" onClick={() => setScope('all')}>Toda a contagem</button>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={20} />
              <input className="input input-search pl-12" placeholder="Pesquisar por VIN" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {items.length === 0 && <p className="card text-center text-muted">Nenhum veículo registrado.</p>}
            {items.map((r) => (
              <article key={r.id} className="card flex min-w-0 items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-muted">REGISTRO Nº {String(r.sequenceNumber).padStart(3, '0')} · {r.blockName}</p>
                  <p className="break-all font-mono text-base font-bold text-navy min-[400px]:text-lg">{r.vin}</p>
                  <p className="text-sm text-muted">{fmtTime(r.scannedAt)}</p>
                </div>
                <button aria-label={`Excluir registro ${r.sequenceNumber}`} onClick={() => setDelTarget(r)}
                  className="rounded-xl p-3 text-err hover:bg-red-50 active:bg-red-100"><Trash2 /></button>
              </article>
            ))}
            {items.length < total && <button className="btn-ghost w-full" onClick={() => loadList(page + 1, true)}>Carregar mais ({total - items.length})</button>}
          </section>
        </>
      )}

      {completed && (
        <section className="card space-y-3">
          <h2 className="text-xl font-extrabold text-navy">CONTAGEM FINALIZADA</h2>
          <SummaryList d={completed} />
          <a className="btn-primary w-full" href={`/api/export/${completed.id}`}><Download size={20} /> BAIXAR EXCEL</a>
          <Link className="btn-ghost w-full" href={`/historico/${completed.id}`}><History size={20} /> VISUALIZAR HISTÓRICO</Link>
          <button className="btn-accent w-full" onClick={() => { setCompleted(null); setResumed(false); setState(null); refresh(); }}>INICIAR NOVA CONTAGEM</button>
        </section>
      )}

      {dup && (
        <Modal title="ATENÇÃO — CHASSI JÁ REGISTRADO" tone="warn">
          <div className="space-y-1">
            <p>Chassi: <b className="font-mono">{dup.vin}</b></p>
            <p>Bloco registrado: <b>{dup.blockName}</b></p>
            <p>Data: <b>{fmtDate(dup.scannedAt)}</b> · Horário: <b>{fmtTime(dup.scannedAt)}</b></p>
            <p>Registro: <b>Nº {dup.sequenceNumber}</b></p>
            <p className="pt-2 font-semibold text-accentDark"><AlertTriangle className="mr-1 inline" size={18} />Este veículo já foi contabilizado nesta contagem.</p>
          </div>
          <button className="btn-accent w-full" onClick={() => { setDup(null); setFocusSignal((n) => n + 1); }}>CONTINUAR LEITURA</button>
        </Modal>
      )}

      {delTarget && (
        <Modal title="Excluir este veículo da contagem?" onClose={() => setDelTarget(null)}>
          <p>Chassi: <b className="font-mono">{delTarget.vin}</b></p>
          <p>Bloco: <b>{delTarget.blockName}</b> · Registro: <b>Nº {delTarget.sequenceNumber}</b></p>
          <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
            <button className="btn-ghost" onClick={() => setDelTarget(null)}>Cancelar</button>
            <button className="btn-danger" onClick={confirmDelete}>Confirmar exclusão</button>
          </div>
        </Modal>
      )}

      {finishModal && state?.batch && (
        <Modal title="FINALIZAR CONTAGEM DO BLOCO?" onClose={() => setFinishModal(false)} tone="warn">
          <p>Bloco: <b>{state.batch.blockName}</b></p>
          <p>Veículos registrados: <b>{state.stats.batchVehicles}</b></p>
          <p>Início: <b>{fmtHM(state.batch.startedAt)}</b> · Agora: <b>{fmtHM(new Date())}</b></p>
          {hasUnresolvedScans && <p className="rounded-lg bg-orange-50 p-2 font-semibold text-accentDark">Resolva todas as leituras pendentes ou rejeitadas antes de finalizar.</p>}
          <div className="space-y-2">
            <button className="btn-ghost w-full" onClick={() => setFinishModal(false)}>Continuar neste bloco</button>
            <button className="btn-accent w-full" disabled={busy || hasUnresolvedScans} onClick={finishBlock}>Finalizar e iniciar outro bloco</button>
            <button className="btn-primary w-full" disabled={busy || hasUnresolvedScans} onClick={() => { setFinishModal(false); setEndModal(true); }}>Finalizar contagem geral</button>
          </div>
        </Modal>
      )}

      {endModal && state?.count && (
        <Modal title="ENCERRAR CONTAGEM?" onClose={() => setEndModal(false)} tone="warn">
          <p>Início: <b>{fmtHM(state.count.startedAt)}</b> · Duração: <b>{duration(state.count.startedAt)}</b></p>
          <p>Blocos: <b>{state.summary.length}</b> · Veículos: <b>{state.stats.total}</b></p>
          <ul className="max-h-[20dvh] space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-2 text-sm">{state.summary.map((b) => <li key={b.blockName}>{b.blockName}: <b>{b.count}</b></li>)}</ul>
          {hasUnresolvedScans && <p className="rounded-lg bg-orange-50 p-2 font-semibold text-accentDark">Não é possível encerrar até resolver todas as leituras pendentes ou rejeitadas.</p>}
          <p className="text-sm text-muted">Depois de encerrada, a contagem não aceita novas leituras.</p>
          <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
            <button className="btn-ghost" onClick={() => setEndModal(false)}>Cancelar</button>
            <button className="btn-accent" disabled={busy || hasUnresolvedScans} onClick={endCount}>{busy ? 'Encerrando…' : 'Encerrar'}</button>
          </div>
        </Modal>
      )}

    </>
  );
}

function SummaryList({ d }: { d: CountDetail }) {
  return (
    <div className="space-y-1 text-sm">
      <p>Data: <b>{fmtDate(d.startedAt)}</b> · Início: <b>{fmtHM(d.startedAt)}</b> · Encerramento: <b>{d.finishedAt ? fmtHM(d.finishedAt) : '—'}</b></p>
      <p>Duração: <b>{duration(d.startedAt, d.finishedAt)}</b> · Blocos: <b>{d.distinctBlocks}</b> · Veículos: <b>{d.total}</b></p>
      <ul>{d.summary.map((b) => <li key={b.blockName}>{b.blockName}: <b>{b.count}</b></li>)}</ul>
    </div>
  );
}

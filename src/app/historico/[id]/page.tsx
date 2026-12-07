'use client';
import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Search } from 'lucide-react';
import { api } from '@/lib/client';
import { fmtDate, fmtHM, fmtTime, duration } from '@/lib/format';
import type { CountDetail, Rec } from '@/types';

export default function HistoryDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [d, setD] = useState<CountDetail | null>(null);
  const [err, setErr] = useState('');
  const [items, setItems] = useState<Rec[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [block, setBlock] = useState('');

  useEffect(() => {
    api<CountDetail & { message?: string }>(`/api/counts/${id}`).then((r) => (r.ok ? setD(r.data) : setErr(r.data?.message ?? 'Contagem não encontrada.'))).catch(() => setErr('Sem conexão.'));
  }, [id]);

  const load = useCallback(async (pg: number, append: boolean) => {
    const u = new URLSearchParams({ countId: id, page: String(pg), pageSize: '50' });
    if (q.trim()) u.set('q', q.trim());
    if (block) u.set('blockName', block);
    const r = await api<{ items: Rec[]; total: number }>(`/api/vehicles?${u}`).catch(() => null);
    if (!r?.ok) return;
    setItems((p) => (append ? [...p, ...r.data.items] : r.data.items)); setTotal(r.data.total); setPage(pg);
  }, [id, q, block]);
  useEffect(() => { const t = setTimeout(() => load(1, false), 250); return () => clearTimeout(t); }, [load]);

  if (err) return <p className="card font-semibold text-err">{err}</p>;
  if (!d) return <p className="text-center text-muted">Carregando…</p>;
  return (
    <>
      <Link href="/historico" className="inline-flex items-center gap-1 font-semibold text-brand"><ArrowLeft size={18} /> Histórico</Link>
      <section className="card space-y-2">
        <h1 className="break-words text-xl font-extrabold text-navy min-[400px]:text-2xl">Contagem de {fmtDate(d.startedAt)}</h1>
        <p className="break-words text-sm">{d.status === 'COMPLETED' ? 'Finalizada' : 'Em andamento'} · {fmtHM(d.startedAt)} → {d.finishedAt ? fmtHM(d.finishedAt) : '—'} · Duração {duration(d.startedAt, d.finishedAt)}</p>
        <p><b>{d.total}</b> veículos · <b>{d.distinctBlocks}</b> blocos distintos</p>
        {d.status === 'COMPLETED'
          ? <a className="btn-primary w-full" href={`/api/export/${d.id}`}><Download size={20} /> BAIXAR EXCEL</a>
          : <p className="rounded-lg bg-soft p-3 text-sm font-semibold text-muted">O Excel ficará disponível quando a contagem for encerrada.</p>}
      </section>
      <section className="card space-y-2">
        <h2 className="font-extrabold text-navy">Blocos</h2>
        {d.batches.map((b) => (
          <div key={b.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg bg-soft p-2 text-sm">
            <span className="min-w-0 flex-1 break-words"><b>{b.blockName}</b> · {fmtHM(b.startedAt)} → {b.finishedAt ? fmtHM(b.finishedAt) : '—'}</span>
            <span className="flex shrink-0 items-center gap-2">{b.vehicles} veíc.
              <a className="rounded-lg bg-brand px-2 py-1 font-bold text-white active:bg-blue-900" href={`/api/export/${d.id}?block=${encodeURIComponent(b.blockName)}`} aria-label={`Excel do bloco ${b.blockName}`}><Download size={16} /></a>
            </span>
          </div>
        ))}
      </section>
      <section id="veiculos" className="space-y-3">
        <h2 className="font-extrabold text-navy">Veículos</h2>
        <div className="flex flex-col gap-2 min-[400px]:flex-row">
          <select className="input w-full min-[400px]:w-40" value={block} onChange={(e) => setBlock(e.target.value)}>
            <option value="">Todos</option>
            {d.summary.map((b) => <option key={b.blockName} value={b.blockName}>{b.blockName}</option>)}
          </select>
          <div className="relative flex-1"><Search className="absolute left-3 top-4 text-muted" size={20} />
            <input className="input input-search pl-12" placeholder="Pesquisar VIN" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        {items.map((r) => (
          <article key={r.id} className="card">
            <p className="text-xs font-bold text-muted">Nº {String(r.sequenceNumber).padStart(3, '0')} · {r.blockName} · {fmtTime(r.scannedAt)}</p>
            <p className="font-mono text-lg font-bold text-navy">{r.vin}</p>
          </article>
        ))}
        {page * 50 < total && <button className="btn-ghost w-full" onClick={() => load(page + 1, true)}>Carregar mais</button>}
      </section>
    </>
  );
}

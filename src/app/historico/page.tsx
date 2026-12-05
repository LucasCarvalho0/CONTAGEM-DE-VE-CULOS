'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Eye, List } from 'lucide-react';
import { api } from '@/lib/client';
import { fmtDate, fmtHM } from '@/lib/format';

interface Row { id: string; status: 'IN_PROGRESS' | 'COMPLETED'; startedAt: string; finishedAt: string | null; vehicles: number; blocks: number }

const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();

export default function HistoryPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [month, setMonth] = useState(''); const [year, setYear] = useState('');
  const [block, setBlock] = useState(''); const [vin, setVin] = useState(''); const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const range = () => {
    if (from || to) return { from, to };
    if (month) { const [y, m] = month.split('-').map(Number); return { from: `${month}-01`, to: `${month}-${String(lastDay(y, m)).padStart(2, '0')}` }; }
    if (/^\d{4}$/.test(year)) return { from: `${year}-01-01`, to: `${year}-12-31` };
    return { from: '', to: '' };
  };
  const qs = () => {
    const r = range(); const u = new URLSearchParams();
    if (r.from) u.set('from', r.from); if (r.to) u.set('to', r.to);
    if (block.trim()) u.set('block', block.trim()); if (vin.trim()) u.set('vin', vin.trim()); if (status) u.set('status', status);
    return u.toString();
  };

  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await api<Row[]>(`/api/history?${qs()}`); if (r.ok) setRows(r.data); } catch { /* offline */ }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, month, year, block, vin, status]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const hasFilter = qs() !== '';
  const clear = () => { setFrom(''); setTo(''); setMonth(''); setYear(''); setBlock(''); setVin(''); setStatus(''); };

  return (
    <>
      <section className="card space-y-3">
        <h1 className="break-words text-xl font-extrabold text-navy min-[400px]:text-2xl">Histórico de contagens</h1>
        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
          <div className="min-w-0"><label className="label">De (dia)</label><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="min-w-0"><label className="label">Até (dia)</label><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <div><label className="label">Mês</label><input type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
          <div><label className="label">Ano</label><input inputMode="numeric" maxLength={4} className="input" placeholder="2026" value={year} onChange={(e) => setYear(e.target.value)} /></div>
          <div><label className="label">Bloco</label><input className="input uppercase" placeholder="BL 10" value={block} onChange={(e) => setBlock(e.target.value)} /></div>
          <div><label className="label">Status</label>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Todos</option><option value="IN_PROGRESS">Em andamento</option><option value="COMPLETED">Finalizada</option>
            </select></div>
        </div>
        <div><label className="label">Chassi (VIN)</label><input className="input uppercase" placeholder="Pesquisar chassi" value={vin} onChange={(e) => setVin(e.target.value.toUpperCase())} /></div>
        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
          <button className="btn-ghost" onClick={clear} disabled={!hasFilter}>Limpar filtros</button>
          <a className="btn-primary" href={`/api/export?${qs()}`}><Download size={20} /> Excel filtrado</a>
        </div>
        <p className="text-xs text-muted">O Excel filtrado reúne as contagens do período e do bloco escolhidos.</p>
      </section>

      {loading && <p className="text-center text-muted">Carregando…</p>}
      {!loading && rows.length === 0 && <p className="card text-center text-muted">Nenhuma contagem encontrada.</p>}
      {rows.map((r) => (
        <article key={r.id} className="card space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-extrabold text-navy">{fmtDate(r.startedAt)}</p>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${r.status === 'COMPLETED' ? 'bg-green-100 text-ok' : 'bg-orange-100 text-accentDark'}`}>
              {r.status === 'COMPLETED' ? 'FINALIZADA' : 'EM ANDAMENTO'}
            </span>
          </div>
          <p className="text-sm text-muted">ID {r.id.slice(-8).toUpperCase()} · {fmtHM(r.startedAt)} → {r.finishedAt ? fmtHM(r.finishedAt) : '—'}</p>
          <p className="text-sm"><b>{r.vehicles}</b> veículos · <b>{r.blocks}</b> blocos</p>
          <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
            <Link className="btn-ghost min-h-[44px] px-2 text-sm" href={`/historico/${r.id}`}><Eye size={18} /> Detalhes</Link>
            <Link className="btn-ghost min-h-[44px] px-2 text-sm" href={`/historico/${r.id}#veiculos`}><List size={18} /> Veículos</Link>
            <a className="btn-primary min-h-[44px] px-2 text-sm" href={`/api/export/${r.id}`}><Download size={18} /> Excel</a>
          </div>
        </article>
      ))}
    </>
  );
}

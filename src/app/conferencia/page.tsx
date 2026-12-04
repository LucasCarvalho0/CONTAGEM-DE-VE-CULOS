'use client';
import { useCallback, useState } from 'react';
import { Search, XCircle } from 'lucide-react';
import ScanField from '@/components/scanner/ScanField';
import { api } from '@/lib/client';
import { fmtDate, fmtTime } from '@/lib/format';

interface Row { id: string; vin: string; blockName: string; sequenceNumber: number; scannedAt: string; countId: string; countStatus: string; countStartedAt: string }
interface Result { vin: string; status: 'COUNTED' | 'HISTORY' | 'NOT_FOUND'; current: Row | null; last: Row | null; records: Row[] }

export default function ConferencePage() {
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState('');
  const [manual, setManual] = useState('');
  const [loading, setLoading] = useState(false);
  const [focus, setFocus] = useState(0);

  const lookup = useCallback(async (raw: string) => {
    setErr(''); setRes(null); setLoading(true);
    try {
      const r = await api<Result & { message?: string }>('/api/conference', { method: 'POST', body: { rawContent: raw } });
      if (r.ok) setRes(r.data); else setErr(r.data?.message ?? 'Erro na consulta.');
    } catch { setErr('Sem conexão. Tente novamente.'); }
    setLoading(false); setFocus((n) => n + 1);
  }, []);

  const head = res?.current ?? res?.last;
  return (
    <>
      <section className="card space-y-3">
        <h1 className="text-2xl font-extrabold text-navy">Conferência</h1>
        <p className="text-sm text-muted">Consulta um veículo sem adicioná-lo à contagem.</p>
        <ScanField title="CHASSI / VIN" onScan={(raw) => lookup(raw)} focusSignal={focus} />
        <div>
          <label className="label" htmlFor="manual">Pesquisa manual por VIN</label>
          <div className="flex gap-2">
            <input id="manual" className="input flex-1 uppercase" placeholder="17 caracteres" value={manual} maxLength={40}
              onChange={(e) => setManual(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && manual && lookup(manual)} />
            <button className="btn-primary" disabled={!manual || loading} onClick={() => lookup(manual)}><Search /></button>
          </div>
        </div>
      </section>

      {err && <div role="alert" className="card flex gap-2 border-err font-semibold text-err"><XCircle /> {err}</div>}

      {res && (
        <section className={`card space-y-2 border-2 ${res.status === 'COUNTED' ? 'border-ok' : res.status === 'HISTORY' ? 'border-brand' : 'border-err'}`}>
          <h2 className={`text-xl font-extrabold ${res.status === 'COUNTED' ? 'text-ok' : res.status === 'HISTORY' ? 'text-brand' : 'text-err'}`}>
            {res.status === 'COUNTED' ? 'VEÍCULO JÁ CONTABILIZADO' : res.status === 'HISTORY' ? 'VEÍCULO LOCALIZADO NO HISTÓRICO' : 'VEÍCULO NÃO LOCALIZADO'}
          </h2>
          <p>Chassi: <b className="font-mono">{res.vin}</b></p>
          {head && (
            <>
              <p>Bloco: <b>{head.blockName}</b></p>
              <p>Data: <b>{fmtDate(head.scannedAt)}</b> · Horário: <b>{fmtTime(head.scannedAt)}</b></p>
            </>
          )}
          {res.status === 'HISTORY' && (
            <p className="rounded-lg bg-soft p-2 text-sm text-muted">Esta é a última localização registrada e não representa necessariamente a localização física atual do veículo.</p>
          )}
          {res.records.length > 1 && (
            <div className="pt-2">
              <p className="label">Registros anteriores</p>
              <ul className="space-y-1 text-sm">
                {res.records.map((r) => (
                  <li key={r.id} className="rounded-lg bg-slate-50 p-2">
                    {fmtDate(r.scannedAt)} {fmtTime(r.scannedAt)} · <b>{r.blockName}</b> · Nº {r.sequenceNumber} · {r.countStatus === 'IN_PROGRESS' ? 'contagem atual' : 'contagem encerrada'}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </>
  );
}

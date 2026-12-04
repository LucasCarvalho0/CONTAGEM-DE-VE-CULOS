const TZ = 'America/Sao_Paulo';
export const fmtDate = (d: string | Date) => new Date(d).toLocaleDateString('pt-BR', { timeZone: TZ });
export const fmtTime = (d: string | Date) =>
  new Date(d).toLocaleTimeString('pt-BR', { timeZone: TZ, hour12: false });
export const fmtHM = (d: string | Date) =>
  new Date(d).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
export const fmtDateTime = (d: string | Date) => `${fmtDate(d)} ${fmtTime(d)}`;

export function duration(a: string | Date, b?: string | Date | null) {
  const ms = Math.max(0, new Date(b ?? Date.now()).getTime() - new Date(a).getTime());
  const m = Math.floor(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}min` : `${m}min`;
}

/** AAAA-MM-DD_HHmm no fuso de São Paulo (para nome de arquivo). */
export function fileStamp(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}_${p.hour}${p.minute}`;
}

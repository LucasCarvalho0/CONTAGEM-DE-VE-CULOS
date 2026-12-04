'use client';
import { X } from 'lucide-react';

export default function Modal({ title, onClose, children, tone = 'default' }: {
  title: string; onClose?: () => void; children: React.ReactNode; tone?: 'default' | 'warn';
}) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-3 sm:items-center">
      <div className={`w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl ${tone === 'warn' ? 'border-t-8 border-accent' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-xl font-extrabold text-navy">{title}</h2>
          {onClose && <button aria-label="Fechar" onClick={onClose} className="rounded-lg p-1 text-muted hover:bg-slate-100"><X /></button>}
        </div>
        {children}
      </div>
    </div>
  );
}

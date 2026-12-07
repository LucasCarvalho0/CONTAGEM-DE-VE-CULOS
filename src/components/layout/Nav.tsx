'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { History, ScanLine, SearchCheck } from 'lucide-react';

const items = [
  { href: '/', label: 'Contagem', icon: ScanLine },
  { href: '/conferencia', label: 'Conferência', icon: SearchCheck },
  { href: '/historico', label: 'Histórico', icon: History },
];

export default function Nav() {
  const path = usePathname();
  const active = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));
  return (
    <>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-3 py-2 min-[360px]:px-4 min-[360px]:py-3">
          <Image
            src="/icons/logo.png"
            alt="Coleta Chassi"
            width={192}
            height={108}
            priority
            className="h-11 w-auto rounded bg-white object-contain p-0.5"
          />
          <nav className="hidden gap-1 md:flex">
            {items.map(({ href, label, icon: I }) => (
              <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${active(href) ? 'bg-brand' : 'hover:bg-white/10 active:bg-white/20'}`}>
                <I size={18} /> {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {items.map(({ href, label, icon: I }) => (
          <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors min-[360px]:min-h-[64px] min-[360px]:text-xs ${active(href) ? 'bg-soft text-brand' : 'text-muted active:bg-blue-100'}`}>
            <I size={20} className="min-[360px]:h-6 min-[360px]:w-6" /> {label}
          </Link>
        ))}
      </nav>
    </>
  );
}

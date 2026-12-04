import type { Metadata, Viewport } from 'next';
import './globals.css';
import Nav from '@/components/layout/Nav';

export const metadata: Metadata = { title: 'Contagem de Veículos', description: 'Contagem e conferência de veículos por QR Code' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Nav />
        <main className="mx-auto w-full max-w-3xl space-y-4 px-3 pb-28 pt-4 md:pb-8">{children}</main>
      </body>
    </html>
  );
}

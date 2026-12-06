import type { Metadata, Viewport } from 'next';
import './globals.css';
import Nav from '@/components/layout/Nav';
import PwaInstallPrompt from '@/components/pwa/PwaInstallPrompt';

export const metadata: Metadata = {
  title: 'Coleta Chassi',
  description: 'Coleta e confer?ncia de chassis por QR Code',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Coleta Chassi', statusBarStyle: 'default' },
  icons: { icon: '/icons/icon-192.png?v=3', apple: '/icons/apple-touch-icon.png?v=3' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0B2545', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <PwaInstallPrompt />
        <Nav />
        <main className="mx-auto w-full max-w-3xl space-y-3 px-1 min-[360px]:space-y-4 min-[360px]:px-3 pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-2 min-[360px]:pt-3 sm:pt-4 md:pb-8">{children}</main>
      </body>
    </html>
  );
}

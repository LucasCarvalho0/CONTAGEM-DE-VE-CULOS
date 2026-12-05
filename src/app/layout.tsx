import type { Metadata, Viewport } from 'next';
import './globals.css';
import Nav from '@/components/layout/Nav';
import PwaInstallPrompt from '@/components/pwa/PwaInstallPrompt';

export const metadata: Metadata = {
  title: 'Contagem de Veículos',
  description: 'Contagem e conferência de veículos por QR Code',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Contagem', statusBarStyle: 'default' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0B2545' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <PwaInstallPrompt />
        <Nav />
        <main className="mx-auto w-full max-w-3xl space-y-4 px-3 pb-28 pt-4 md:pb-8">{children}</main>
      </body>
    </html>
  );
}

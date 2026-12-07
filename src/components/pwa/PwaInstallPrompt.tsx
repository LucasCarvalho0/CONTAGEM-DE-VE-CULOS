'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Smartphone } from 'lucide-react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const CHOICE_KEY = 'contagem-pwa-install-choice';
type Platform = 'ios' | 'android' | 'computer' | 'other';

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows|Macintosh|Mac OS|Linux|X11/i.test(ua)) return 'computer';
  return 'other';
}

export default function PwaInstallPrompt() {
  const installEvent = useRef<InstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false);
  const [instructions, setInstructions] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [platform, setPlatform] = useState<Platform>('other');

  useEffect(() => {
    setPlatform(detectPlatform());
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;

    const choice = localStorage.getItem(CHOICE_KEY);
    if (!standalone && choice !== 'declined' && choice !== 'installed') setOpen(true);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      installEvent.current = event as InstallPromptEvent;
    };
    const onInstalled = () => {
      localStorage.setItem(CHOICE_KEY, 'installed');
      setOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    navigator.serviceWorker?.register('/sw.js').catch((error) => {
      console.error('Não foi possível preparar o aplicativo para instalação.', error);
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const skipInstall = () => {
    localStorage.setItem(CHOICE_KEY, 'declined');
    setOpen(false);
  };

  const install = async () => {
    if (platform === 'ios') {
      setInstructions(true);
      return;
    }

    let prompt = installEvent.current;
    if (!prompt) {
      setInstalling(true);
      try {
        await Promise.race([
          navigator.serviceWorker?.ready,
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      } finally {
        setInstalling(false);
      }
      prompt = installEvent.current;
      if (!prompt) {
        setInstructions(true);
        return;
      }
    }

    setInstalling(true);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      installEvent.current = null;
      if (choice.outcome === 'accepted') localStorage.setItem(CHOICE_KEY, 'installed');
      else localStorage.setItem(CHOICE_KEY, 'declined');
      setOpen(false);
    } catch {
      installEvent.current = null;
      setInstructions(true);
    } finally {
      setInstalling(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-navy/65 p-3 backdrop-blur-sm sm:items-center">
      <section
        aria-labelledby="pwa-install-title"
        aria-modal="true"
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-8"
        role="dialog"
      >
        <div className="mx-auto mb-5 flex h-20 w-36 items-center justify-center overflow-hidden rounded-2xl bg-white">
          {instructions ? <Smartphone aria-hidden="true" className="text-brand" size={32} /> : (
            <Image src="/icons/logo.png" alt="Coleta Chassi" width={160} height={90} priority className="h-full w-full object-contain" />
          )}
        </div>
        <h1 className="text-center text-2xl font-extrabold text-navy" id="pwa-install-title">
          {instructions ? 'Como instalar o Coleta Chassi' : 'Instalar o Coleta Chassi'}
        </h1>

        {instructions ? (
          <div className="mt-4 space-y-3 text-center text-sm leading-6 text-slate-600">
            {platform === 'ios' ? (
              <p>No menu <strong>Compartilhar</strong>, escolha <strong>Adicionar à Tela de Início</strong> e confirme. O ícone instalado usará a logo do Coleta Chassi.</p>
            ) : (
              <p>Este navegador não abriu a instalação automática. Abra o menu do navegador e escolha <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>. No computador, procure <strong>Instalar Coleta Chassi</strong> no menu da barra de endereço.</p>
            )}
          </div>
        ) : (
          <p className="mt-3 text-center leading-6 text-slate-600">
            {platform === 'android'
              ? 'Android detectado. Toque em instalar para abrir a instalação do Coleta Chassi neste dispositivo.'
              : platform === 'ios'
                ? 'iPhone ou iPad detectado. Toque em instalar para adicionar o Coleta Chassi à Tela de Início.'
                : platform === 'computer'
                  ? 'Computador detectado. Toque em instalar para abrir a instalação do Coleta Chassi neste navegador.'
                  : 'Instale o aplicativo com a logo Coleta Chassi no seu dispositivo, ou continue usando este link no navegador.'}
          </p>
        )}

        <div className="mt-7 grid gap-3">
          {instructions ? (
            <button className="btn-primary w-full" onClick={skipInstall}>Entendi</button>
          ) : (
            <>
              <button className="btn-primary w-full" disabled={installing} onClick={install}>
                {installing ? 'Abrindo instalação…' : platform === 'ios' ? 'Ver como instalar' : 'Instalar aplicativo'}
              </button>
              <button className="btn-ghost w-full" onClick={skipInstall}>Continuar pelo navegador</button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

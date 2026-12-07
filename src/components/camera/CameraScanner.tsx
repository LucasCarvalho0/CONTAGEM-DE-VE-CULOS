'use client';
import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { Flashlight, X } from 'lucide-react';

interface Props {
  onResult: (text: string) => void | Promise<void>;
  onClose: () => void;
  continuous?: boolean;
  paused?: boolean;
  statusSlot?: React.ReactNode;
}

export default function CameraScanner({ onResult, onClose, continuous = false, paused = false, statusSlot }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const processing = useRef(false);
  const last = useRef({ text: '', t: 0 });
  const pausedRef = useRef(paused);
  const wasPaused = useRef(paused);
  pausedRef.current = paused;
  const cb = useRef({ onResult, onClose });
  cb.current = { onResult, onClose };
  const [error, setError] = useState('');
  const [torchOk, setTorchOk] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    if (wasPaused.current && !paused && last.current.text) last.current.t = Date.now();
    wasPaused.current = paused;
  }, [paused]);

  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current!;
    const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 150 });
    const processScan = (text: string) => {
      processing.current = true;
      const pending = cb.current.onResult(text);
      if (!continuous) cb.current.onClose();
      void Promise.resolve(pending).catch(() => {}).finally(() => { processing.current = false; });
    };
    reader
      .decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } } }, video, (result) => {
        if (!result || pausedRef.current || processing.current) return;
        const text = result.getText();
        const now = Date.now();
        const same = text === last.current.text && now - last.current.t < 4000;
        last.current = { text, t: now }; // enquanto o mesmo QR estiver enquadrado, não reprocessa
        if (same) return;
        processScan(text);
      })
      .then((c) => {
        if (cancelled) return c.stop();
        controls.current = c;
        const track = (video.srcObject as MediaStream | null)?.getVideoTracks()[0];
        setTorchOk(!!(track?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch);
      })
      .catch(() => setError('Não foi possível acessar a câmera. Libere a permissão no navegador e tente de novo.'));
    return () => {
      cancelled = true;
      controls.current?.stop();
      (video.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    };
  }, [continuous]);

  async function toggleTorch() {
    const track = (videoRef.current?.srcObject as MediaStream | null)?.getVideoTracks()[0];
    try {
      await track?.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] });
      setTorchOn(!torchOn);
    } catch { /* lanterna não suportada */ }
  }

  return (
    <div className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-slate-950">
      <div className="relative h-[50dvh] min-h-60 max-h-[56dvh] shrink-0 bg-black">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
        <div className="pointer-events-none absolute inset-x-0 bottom-20 top-14 flex items-center justify-center">
          <div className="camera-frame rounded-2xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
        </div>
        <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-xl bg-slate-950/75 px-3 py-2 text-white shadow-lg">
          <p className="text-sm font-extrabold min-[400px]:text-base">Escaneie o QR Code ou código de barras da VIN label</p>
          <p className="text-xs text-slate-200 min-[400px]:text-sm">Enquadre o código no centro da tela.</p>
        </div>
        {error && <p className="absolute inset-x-4 top-1/3 rounded-xl bg-err p-4 text-center font-semibold text-white">{error}</p>}
        <div className="absolute right-3 top-3 z-10 flex gap-2">
          {torchOk && (
            <button aria-pressed={torchOn} onClick={toggleTorch}
              className={`min-h-11 min-w-11 rounded-full p-2.5 text-white ${torchOn ? 'bg-accent' : 'bg-white/25'}`} aria-label="Lanterna"><Flashlight /></button>
          )}
          <button onClick={onClose} className="min-h-11 min-w-11 rounded-full bg-white/25 p-2.5 text-white active:bg-white/40" aria-label="Fechar câmera"><X /></button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50 pb-[env(safe-area-inset-bottom)] text-slate-900">{statusSlot ?? <p className="p-4 text-center text-sm">Aponte para o QR Code ou código de barras do veículo.</p>}</div>
    </div>
  );
}

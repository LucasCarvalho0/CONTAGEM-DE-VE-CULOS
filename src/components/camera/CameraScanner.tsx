'use client';
import { useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader, type IScannerControls } from '@zxing/browser';
import { Flashlight, X } from 'lucide-react';

interface Props {
  onResult: (text: string) => void | Promise<void>;
  onClose: () => void;
  continuous?: boolean;
  statusSlot?: React.ReactNode;
}

export default function CameraScanner({ onResult, onClose, continuous = false, statusSlot }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const processing = useRef(false);
  const queuedScans = useRef<string[]>([]);
  const last = useRef({ text: '', t: 0 });
  const cb = useRef({ onResult, onClose });
  cb.current = { onResult, onClose };
  const [error, setError] = useState('');
  const [torchOk, setTorchOk] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current!;
    const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 150 });
    const processScan = (text: string) => {
      processing.current = true;
      const pending = cb.current.onResult(text);
      if (!continuous) cb.current.onClose();
      void Promise.resolve(pending).catch(() => {}).finally(() => {
        const next = queuedScans.current.shift();
        if (continuous && next) processScan(next);
        else processing.current = false;
      });
    };
    reader
      .decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } } }, video, (result) => {
        if (!result) return;
        const text = result.getText();
        const now = Date.now();
        const same = text === last.current.text && now - last.current.t < 4000;
        last.current = { text, t: now }; // enquanto o mesmo QR estiver enquadrado, não reprocessa
        if (same) return;
        if (processing.current) {
          if (continuous && queuedScans.current.length < 12 && !queuedScans.current.includes(text)) queuedScans.current.push(text);
          return;
        }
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
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="relative flex-1">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="camera-frame rounded-2xl border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
        </div>
        {error && <p className="absolute inset-x-4 top-1/3 rounded-xl bg-err p-4 text-center font-semibold text-white">{error}</p>}
        <div className="absolute right-3 top-3 flex gap-2">
          {torchOk && (
            <button aria-pressed={torchOn} onClick={toggleTorch}
              className={`min-h-11 min-w-11 rounded-full p-2.5 text-white ${torchOn ? 'bg-accent' : 'bg-white/25'}`} aria-label="Lanterna"><Flashlight /></button>
          )}
          <button onClick={onClose} className="min-h-11 min-w-11 rounded-full bg-white/25 p-2.5 text-white active:bg-white/40" aria-label="Fechar câmera"><X /></button>
        </div>
      </div>
      <div className="shrink-0 bg-navy p-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] text-white min-[360px]:p-3">{statusSlot ?? <p className="text-center text-sm">Aponte para o QR Code do veículo.</p>}</div>
    </div>
  );
}

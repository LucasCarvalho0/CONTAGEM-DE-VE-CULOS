'use client';
import { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard } from 'lucide-react';
import CameraScanner from '@/components/camera/CameraScanner';
import type { ScanSource } from '@/types';

const TERMINATORS = (process.env.NEXT_PUBLIC_SCAN_TERMINATORS ?? 'Enter,Tab').split(',').map((s) => s.trim());
const IDLE_MS = Number(process.env.NEXT_PUBLIC_SCAN_IDLE_MS ?? 0);

interface Props {
  onScan: (raw: string, source: ScanSource) => void | Promise<void>;
  disabled?: boolean;
  continuousCamera?: boolean;
  statusSlot?: React.ReactNode;
  focusSignal?: number;
  onCameraOpen?: () => void;
  placeholder?: string;
  title?: string;
}

export default function ScanField({
  onScan, disabled, continuousCamera = false, statusSlot, focusSignal, onCameraOpen, placeholder = 'Bipe ou escaneie o QR Code', title = 'CHASSI / VIN',
}: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [value, setValue] = useState('');
  const [cam, setCam] = useState(false);
  const [kb, setKb] = useState(false); // teclado virtual só quando o operador pedir

  useEffect(() => {
    if (!disabled && !cam) ref.current?.focus();
  }, [disabled, cam, focusSignal]);

  function submit(raw = ref.current?.value ?? '') {
    clearTimeout(idle.current);
    if (!raw.trim()) return;
    setValue('');
    if (ref.current) ref.current.value = '';
    onScan(raw, 'INDUSTRIAL_SCANNER');
    ref.current?.focus();
  }

  return (
    <div>
      <label className="label" htmlFor="scan">{title}</label>
      <div className="flex gap-2">
        <input
          id="scan" ref={ref} value={value} disabled={disabled} placeholder={placeholder}
          inputMode={kb ? 'text' : 'none'} autoComplete="off" autoCapitalize="characters" spellCheck={false}
          className="input scan-input flex-1 tracking-wide placeholder:text-slate-500"
          onChange={(e) => {
            setValue(e.target.value);
            if (IDLE_MS > 0) {
              clearTimeout(idle.current);
              const v = e.target.value;
              idle.current = setTimeout(() => submit(v), IDLE_MS);
            }
          }}
          onKeyDown={(e) => {
            if (TERMINATORS.includes(e.key)) { e.preventDefault(); submit(e.currentTarget.value); }
          }}
        />
        <button type="button" aria-pressed={kb} onClick={() => { setKb(!kb); setTimeout(() => ref.current?.focus(), 0); }}
          className="btn-ghost h-11 w-11 shrink-0 px-0" aria-label="Alternar teclado"><Keyboard /></button>
        <button type="button" disabled={disabled} onClick={() => { onCameraOpen?.(); setCam(true); }} className="btn-accent h-11 w-11 shrink-0 px-0" aria-label="Abrir câmera">
          <Camera />
        </button>
      </div>
      {cam && (
        <CameraScanner continuous={continuousCamera} paused={disabled} statusSlot={statusSlot} onClose={() => setCam(false)}
          onResult={(t) => onScan(t, 'CAMERA')} />
      )}
    </div>
  );
}

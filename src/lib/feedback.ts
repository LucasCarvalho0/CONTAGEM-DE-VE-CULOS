let ctx: AudioContext | null = null;
export function beep(kind: 'ok' | 'err') {
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = kind === 'ok' ? 880 : 220;
    g.gain.value = 0.12;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (kind === 'ok' ? 0.12 : 0.35));
  } catch { /* sem áudio */ }
}
export function buzz(pattern: number | number[] = 80) {
  try { navigator.vibrate?.(pattern); } catch { /* sem vibração */ }
}

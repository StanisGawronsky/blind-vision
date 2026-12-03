import type { Cue } from '../domain/session';

let ctx: AudioContext | null = null;

/** Wspólny kontekst dźwięku dla sygnałów i nagrań głosu. */
export const audioContext = (): AudioContext => (ctx ??= new AudioContext());

/** Musi być wywołane w obsłudze kliknięcia (polityka autoodtwarzania). */
export const unlockAudio = (): void => {
  void audioContext().resume();
};

const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.25) => {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = ctx.currentTime + start;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
};

const PATTERNS: Record<Cue, { notes: [number, number, number][]; type: OscillatorType; length: number }> = {
  // Bodziec gotowy: jeden miękki dźwięk.
  ready: { notes: [[660, 0, 0.35]], type: 'sine', length: 400 },
  // Trafienie: wznoszące się trzy nuty.
  hit: { notes: [[523, 0, 0.15], [659, 0.12, 0.15], [784, 0.24, 0.3]], type: 'triangle', length: 550 },
  // Pudło: dwa niskie, opadające.
  miss: { notes: [[311, 0, 0.25], [233, 0.22, 0.4]], type: 'square', length: 650 },
  // Niezrozumienie: dwa krótkie, równe.
  unknown: { notes: [[440, 0, 0.1], [440, 0.15, 0.1]], type: 'sine', length: 300 },
};

export const playCue = (cue: Cue): Promise<void> => {
  const p = PATTERNS[cue];
  if (ctx && ctx.state !== 'running') void ctx.resume();
  p.notes.forEach(([f, s, d]) => tone(f, s, d, p.type, p.type === 'square' ? 0.12 : 0.25));
  return new Promise((res) => setTimeout(res, p.length));
};

/** Cichy takt odliczania (ostatni wyżej). */
export const playTick = (last = false): void => {
  if (ctx && ctx.state !== 'running') void ctx.resume();
  tone(last ? 1320 : 880, 0, 0.09, 'sine', 0.12);
};

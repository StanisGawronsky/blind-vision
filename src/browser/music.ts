// Muzyka transu do Protokołu: fale alfa i spokojne tło, generowane na żywo w przeglądarce —
// bez plików i bez cudzych nagrań.
//
// Rdzeń to dwa czyste tony różniące się o ALPHA_HZ: w słuchawkach stereo lewe ucho słyszy
// 200 Hz, prawe 210 Hz (dudnienie binauralne). W głośniku albo w słuchawce mono (Bluetooth
// w trybie rozmowy) tony się mieszają i dają zwykłe dudnienie 10 Hz — fale alfa działają w obu
// przypadkach. Pod spodem ciepły, niski akord, który powoli „oddycha”, i szum fal w rytmie
// ok. 6 oddechów na minutę. Cicho, z kilkusekundowym wejściem i wyjściem; przycisza się, gdy
// aplikacja słucha odpowiedzi.
import { audioContext } from './sounds';

/** Fale alfa: 8–12 Hz; 10 Hz to środek pasma. */
export const ALPHA_HZ = 10;
export const CARRIER_HZ = 200;
/** Rytm fal i „oddechu” akordu: 10 s na cykl ≈ 6 oddechów na minutę. */
export const BREATH_HZ = 0.1;
/**
 * Głośność całości: ok. -32 dBFS RMS, ok. 13 dB pod lektorem (nagrania mają -16 LUFS) —
 * tło, które słychać, ale które nie przykrywa słów.
 */
const LEVEL = 0.2;
/** Ułamek głośności w czasie nasłuchu — mniej muzyki w mikrofonie. */
const DUCKED = 0.4;

export interface Trance {
  output: GainNode;
  stop: (when: number) => void;
}

/** Brązowy szum (miękki, „morski”), z końcem równym początkowi — pętla bez trzasku. */
const brownNoise = (ctx: BaseAudioContext, seconds: number): AudioBuffer => {
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  let seed = 12345;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.02 * random()) / 1.02;
    data[i] = last;
  }
  const n = data.length;
  const drift = data[n - 1] - data[0];
  let peak = 0;
  for (let i = 0; i < n; i++) {
    data[i] -= data[0] + (drift * i) / (n - 1);
    peak = Math.max(peak, Math.abs(data[i]));
  }
  for (let i = 0; i < n; i++) data[i] /= peak || 1;
  return buffer;
};

/** Buduje graf dźwięku w podanym kontekście (także OfflineAudioContext — do sprawdzeń). */
export const buildTrance = (ctx: BaseAudioContext): Trance => {
  const output = ctx.createGain();
  const sources: AudioScheduledSourceNode[] = [];
  const osc = (type: OscillatorType, frequency: number, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = frequency;
    o.detune.value = detune;
    sources.push(o);
    return o;
  };
  const lfo = (frequency: number, depth: number, param: AudioParam) => {
    const g = ctx.createGain();
    g.gain.value = depth;
    osc('sine', frequency).connect(g).connect(param);
  };

  // Fale alfa: lewe ucho 200 Hz, prawe 210 Hz.
  const merger = ctx.createChannelMerger(2);
  const left = ctx.createGain();
  const right = ctx.createGain();
  left.gain.value = right.gain.value = 0.16;
  osc('sine', CARRIER_HZ).connect(left).connect(merger, 0, 0);
  osc('sine', CARRIER_HZ + ALPHA_HZ).connect(right).connect(merger, 0, 1);
  merger.connect(output);

  // Ciepły akord A (55, 82,5, 110, 165 Hz), lekko rozstrojony, przez filtr, który oddycha.
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 420;
  padFilter.Q.value = 0.7;
  const pad = ctx.createGain();
  pad.gain.value = 0.05;
  for (const [f, detune] of [[55, 0], [82.5, 4], [110, -3], [165, 5]]) osc('triangle', f, detune).connect(padFilter);
  lfo(BREATH_HZ, 180, padFilter.frequency);
  padFilter.connect(pad).connect(output);

  // Szum fal: głośniejszy na „wdechu”, cichszy na „wydechu”.
  const noise = ctx.createBufferSource();
  noise.buffer = brownNoise(ctx, 8);
  noise.loop = true;
  sources.push(noise);
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'lowpass';
  noiseFilter.frequency.value = 650;
  const waves = ctx.createGain();
  waves.gain.value = 0.06;
  lfo(BREATH_HZ, 0.045, waves.gain);
  noise.connect(noiseFilter).connect(waves).connect(output);

  const t = ctx.currentTime;
  sources.forEach((s) => s.start(t));
  return { output, stop: (when) => sources.forEach((s) => s.stop(when)) };
};

let current: { trance: Trance; master: GainNode } | null = null;

const rampTo = (gain: AudioParam, value: number, seconds: number) => {
  const t = audioContext().currentTime;
  gain.cancelScheduledValues(t);
  gain.setValueAtTime(gain.value, t);
  gain.linearRampToValueAtTime(value, t + seconds);
};

/** Włącza muzykę z płynnym wejściem (nic nie robi, gdy już gra). */
export const startMusic = (fadeSec = 8): void => {
  if (current) return;
  const ctx = audioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  const trance = buildTrance(ctx);
  trance.output.connect(master).connect(ctx.destination);
  current = { trance, master };
  rampTo(master.gain, LEVEL, fadeSec);
};

/** Wycisza i zatrzymuje muzykę. */
export const stopMusic = (fadeSec = 4): void => {
  if (!current) return;
  const { trance, master } = current;
  current = null;
  rampTo(master.gain, 0, fadeSec);
  trance.stop(audioContext().currentTime + fadeSec + 0.1);
  setTimeout(() => master.disconnect(), (fadeSec + 0.5) * 1000);
};

/** Przycisza muzykę na czas nasłuchu i przywraca ją potem. */
export const duckMusic = (ducked: boolean): void => {
  if (current) rampTo(current.master.gain, ducked ? LEVEL * DUCKED : LEVEL, 1.2);
};

export const isMusicPlaying = (): boolean => current !== null;

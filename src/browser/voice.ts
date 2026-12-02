// Głos z nagrań wygenerowanych Piperem (npm run voice).
// Każdy odcinek wypowiedzi ma swoje mp3; brakujące odcinki czyta syntezator przeglądarki.
import { splitSegments } from '../domain/phrases';
import { audioContext } from './sounds';
import { speak as synthSpeak, stopSpeaking as synthStop } from './speech';

const BASE = `${import.meta.env.BASE_URL}voice/`;
const GAP_MS = { ':': 120, default: 220 };

let files: Record<string, string> = {};
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let current: AudioBufferSourceNode | null = null;
let generation = 0;

const load = (file: string): Promise<AudioBuffer | null> => {
  let p = buffers.get(file);
  if (!p) {
    p = fetch(BASE + file)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((data) => audioContext().decodeAudioData(data))
      .catch((e) => {
        console.warn('Nie udało się wczytać nagrania', file, e);
        return null;
      });
    buffers.set(file, p);
  }
  return p;
};

/** Wczytuje spis nagrań i dekoduje je w tle. Zwraca nazwę głosu albo null, gdy nagrań brak. */
export const initRecordedVoice = async (): Promise<string | null> => {
  try {
    const r = await fetch(`${BASE}manifest.json`);
    if (!r.ok) return null;
    const manifest = (await r.json()) as { voice: string; phrases: Record<string, string> };
    files = manifest.phrases;
    Object.values(files).forEach((f) => void load(f));
    return manifest.voice;
  } catch {
    return null;
  }
};

const play = (buffer: AudioBuffer): Promise<void> =>
  new Promise((resolve) => {
    const ctx = audioContext();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.onended = () => {
      if (current === src) current = null;
      resolve();
    };
    current = src;
    src.start();
  });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const speak = async (text: string): Promise<void> => {
  const my = ++generation;
  const segments = splitSegments(text);
  for (let i = 0; i < segments.length; i++) {
    if (my !== generation) return;
    const seg = segments[i];
    const file = files[seg];
    const buffer = file ? await load(file) : null;
    if (my !== generation) return;
    if (buffer) await play(buffer);
    else await synthSpeak(seg);
    if (i < segments.length - 1) await sleep(seg.endsWith(':') ? GAP_MS[':'] : GAP_MS.default);
  }
};

export const stopSpeaking = (): void => {
  generation++;
  try {
    current?.stop();
  } catch {
    /* już zatrzymane */
  }
  current = null;
  synthStop();
};

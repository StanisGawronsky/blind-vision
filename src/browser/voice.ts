// Głos z nagrań wygenerowanych przez ElevenLabs (npm run voice).
// Każdy odcinek wypowiedzi ma swoje mp3; brakujące odcinki czyta syntezator przeglądarki.
import { splitSegments } from '../domain/phrases';
import { audioContext } from './sounds';
import { log, speak as synthSpeak, stopSpeaking as synthStop } from './speech';

const BASE = `${import.meta.env.BASE_URL}voice/`;
/**
 * Pauzy (nagrania są przycięte z ciszy, więc cały oddech robimy tu): krótka po dwukropku
 * („Wynik: 7 na 10.”), wyraźna między zdaniami i dłuższa między osobnymi komunikatami
 * („Koniec serii…” → „Przejść do kształtów?”), żeby nie zlewały się w jeden potok.
 */
const GAP_MS = { colon: 220, sentence: 500, utterance: 800 };
let lastEnded = 0;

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
    // Wczytujemy w tle po kilka naraz, żeby nie zablokować strony setkami dekodowań.
    const queue = [...new Set(Object.values(files))];
    const worker = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) await load(f);
    };
    for (let i = 0; i < 4; i++) void worker();
    return manifest.voice;
  } catch {
    return null;
  }
};

const play = async (buffer: AudioBuffer): Promise<void> => {
  const ctx = audioContext();
  if (ctx.state !== 'running') {
    log('kontekst dźwięku:', ctx.state, '— wznawiam');
    await Promise.race([ctx.resume(), sleep(500)]);
  }
  await new Promise<void>((resolve) => {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    // Gdyby „ended” nie przyszło (uśpiony dźwięk), nie czekamy w nieskończoność.
    const guard = setTimeout(() => {
      log('nagranie nie zgłosiło końca — idę dalej');
      done();
    }, buffer.duration * 1000 + 1500);
    const done = () => {
      clearTimeout(guard);
      if (current === src) current = null;
      resolve();
    };
    src.onended = done;
    current = src;
    src.start();
  });
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const speak = async (text: string): Promise<void> => {
  const my = ++generation;
  const sinceLast = performance.now() - lastEnded;
  if (lastEnded && sinceLast < GAP_MS.utterance) await sleep(GAP_MS.utterance - sinceLast);
  const segments = splitSegments(text);
  for (let i = 0; i < segments.length; i++) {
    if (my !== generation) return;
    const seg = segments[i];
    const file = files[seg];
    const buffer = file ? await load(file) : null;
    log('mówię:', seg, buffer ? '' : '(syntezator)');
    if (my !== generation) return;
    if (buffer) await play(buffer);
    else await synthSpeak(seg);
    if (i < segments.length - 1) await sleep(seg.endsWith(':') ? GAP_MS.colon : GAP_MS.sentence);
  }
  if (my === generation) lastEnded = performance.now();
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

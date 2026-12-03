// Rozpoznawanie mowy offline: polski model Vosk w WebAssembly, w osobnym wątku.
// Dla przeglądarek bez własnego rozpoznawania (Chrome i inne na iPhonie, Firefox).
// Model (~50 MB) pobiera się raz; biblioteka trzyma go potem w IndexedDB.
import type { KaldiRecognizer, VoskClient } from '@lichess-org/vosk-browser';
import wasmUrl from '@lichess-org/vosk-browser/dist/vosk.wasm?url';
import workerUrl from '@lichess-org/vosk-browser/dist/vosk.worker.js?url';
import type { ExerciseId } from '../domain/exercises';
import { offlineGrammar, UNKNOWN_WORD } from '../domain/grammar';
import { audioContext } from './sounds';
import { log } from './speech';

const MODEL_URL = `${import.meta.env.BASE_URL}models/vosk-model-small-pl-0.22.tar.gz`;
const ECHO_TAIL_S = 0.25;

let client: Promise<VoskClient> | null = null;

/** Wczytuje model mowy; za pierwszym razem pobiera go z sieci. Można wołać wiele razy. */
export const loadOfflineModel = (): Promise<VoskClient> => {
  if (!client) {
    const absolute = (url: string) => new URL(url, location.href).href;
    client = import('@lichess-org/vosk-browser')
      .then(({ createVoskClient }) =>
        createVoskClient({
          modelUrl: absolute(MODEL_URL),
          workerUrl: absolute(workerUrl),
          wasmUrl: absolute(wasmUrl),
          logLevel: -1,
        }),
      )
      .catch((e) => {
        client = null; // następna próba pobierze od nowa
        throw e;
      });
  }
  return client;
};

/** Wynik bez słowa-worka: „[unk] czerwony” → „czerwony”, „[unk]” → „”. */
export const cleanTranscript = (text: string): string =>
  text
    .split(/\s+/)
    .filter((w) => w && w !== UNKNOWN_WORD)
    .join(' ');

export interface OfflineEar {
  /** Słucha jednej wypowiedzi, ze słownikiem danego Ćwiczenia (bez niego: same Komendy). */
  listen(exercise?: ExerciseId, onState?: (listening: boolean) => void): { result: Promise<string[]>; cancel: () => void };
  close(): void;
}

/**
 * Podpina mikrofon do modelu na czas Sesji. Dźwięk płynie do modelu tylko podczas
 * nasłuchu — głos aplikacji (mówiony wcześniej) nie trafia do rozpoznawania.
 */
export const openOfflineEar = async (stream: MediaStream): Promise<OfflineEar> => {
  const vosk = await loadOfflineModel();
  const ctx = audioContext();
  const source = ctx.createMediaStreamSource(stream);
  // ScriptProcessor jest przestarzały, ale działa wszędzie (także w WebKit na iOS)
  // i nie wymaga osobnego pliku jak AudioWorklet. Wyjście to cisza.
  const node = ctx.createScriptProcessor(4096, 1, 1);
  let active: KaldiRecognizer | null = null;
  let acceptAfter = 0;
  node.onaudioprocess = (e) => {
    if (!active || ctx.currentTime < acceptAfter) return;
    try {
      active.acceptWaveformFloat(new Float32Array(e.inputBuffer.getChannelData(0)), ctx.sampleRate);
    } catch (err) {
      log('offline: acceptWaveform nieudane', err);
    }
  };
  source.connect(node);
  node.connect(ctx.destination);

  const listen: OfflineEar['listen'] = (exercise, onState) => {
    let finish!: (alts: string[]) => void;
    const result = new Promise<string[]>((resolve) => {
      const recognizer = new vosk.KaldiRecognizer(ctx.sampleRate, JSON.stringify(offlineGrammar(exercise)));
      let done = false;
      finish = (alts) => {
        if (done) return;
        done = true;
        if (active === recognizer) active = null;
        recognizer.remove();
        onState?.(false);
        resolve(alts);
      };
      recognizer.on('result', (m) => {
        if (m.event !== 'result') return;
        const raw = m.result.text;
        const text = cleanTranscript(raw);
        log('offline usłyszane:', JSON.stringify(raw));
        // Cisza i sam szum („[unk]”) nie kończą nasłuchu — czekamy dalej, jak w Chrome.
        if (text) finish([text]);
      });
      recognizer.on('error', (m) => log('offline: błąd', m));
      // Pierwsze ćwierć sekundy to jeszcze pogłos głosu aplikacji — nie słuchamy go.
      acceptAfter = ctx.currentTime + ECHO_TAIL_S;
      active = recognizer;
      onState?.(true);
    });
    return { result, cancel: () => finish([]) };
  };

  return {
    listen,
    close: () => {
      active = null;
      node.onaudioprocess = null;
      source.disconnect();
      node.disconnect();
    },
  };
};

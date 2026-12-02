// Głos (syntezator przeglądarki) i słuch (Web Speech API w Chrome/Edge).

interface RecognitionAlternative { transcript: string }
interface RecognitionResultEvent { results: ArrayLike<ArrayLike<RecognitionAlternative>> }
interface RecognitionErrorEvent { error: string }
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: ((e: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

const RecognitionImpl: RecognitionCtor | undefined =
  (window as unknown as { SpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition;

export const recognitionSupported = (): boolean => RecognitionImpl !== undefined;

export class MicrophoneDenied extends Error {}

/**
 * Słucha jednej wypowiedzi. Gdy przeglądarka skończy nasłuch bez wyniku (cisza),
 * zaczyna od nowa — czekamy bez limitu czasu.
 */
export const listenOnce = (lang: string, onState?: (listening: boolean) => void): {
  result: Promise<string[]>;
  cancel: () => void;
} => {
  if (!RecognitionImpl) throw new Error('Brak rozpoznawania mowy w tej przeglądarce.');
  let current: Recognition | null = null;
  let settled = false;
  let resolveFn!: (v: string[]) => void;
  let rejectFn!: (e: Error) => void;
  const result = new Promise<string[]>((res, rej) => {
    resolveFn = res;
    rejectFn = rej;
  });

  const finish = (fn: () => void) => {
    if (settled) return;
    settled = true;
    onState?.(false);
    fn();
  };

  let failures = 0;
  const start = () => {
    if (settled) return;
    const rec = new RecognitionImpl();
    current = rec;
    rec.lang = lang;
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = 5;
    let got = false;
    rec.onresult = (e) => {
      const first = e.results[0];
      const alts = Array.from({ length: first.length }, (_, i) => first[i].transcript);
      got = true;
      failures = 0;
      finish(() => resolveFn(alts));
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        finish(() => rejectFn(new MicrophoneDenied(e.error)));
      } else if (e.error === 'network' || e.error === 'audio-capture') {
        failures++;
      }
    };
    rec.onend = () => {
      if (got || settled) return;
      // Cisza albo chwilowy błąd — słuchamy dalej (z przerwą po błędach sieci).
      setTimeout(start, failures > 0 ? Math.min(5000, 500 * failures) : 0);
    };
    onState?.(true);
    rec.start();
  };
  start();

  return {
    result,
    cancel: () => {
      finish(() => resolveFn([]));
      current?.abort();
    },
  };
};

let voice: SpeechSynthesisVoice | null = null;

const pickVoice = (): SpeechSynthesisVoice | null => {
  const voices = speechSynthesis.getVoices();
  const pl = voices.filter((v) => v.lang.toLowerCase().startsWith('pl'));
  // Głosy Google/„Natural” brzmią zwykle lepiej niż systemowe.
  return pl.find((v) => /google|natural|zosia|ewa/i.test(v.name)) ?? pl[0] ?? null;
};

/** Ładuje listę głosów (Chrome robi to asynchronicznie). */
export const initVoice = async (): Promise<string | null> => {
  if (!('speechSynthesis' in window)) return null;
  voice = pickVoice();
  if (!voice) {
    await new Promise<void>((res) => {
      const t = setTimeout(res, 1500);
      speechSynthesis.addEventListener('voiceschanged', () => {
        clearTimeout(t);
        res();
      }, { once: true });
    });
    voice = pickVoice();
  }
  return voice?.name ?? null;
};

export const speak = (text: string): Promise<void> =>
  new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'pl-PL';
    if (voice) u.voice = voice;
    u.rate = 1;
    // Chrome czasem nie wysyła „end” — zabezpieczenie czasowe.
    const guard = setTimeout(resolve, 2000 + text.length * 120);
    const done = () => {
      clearTimeout(guard);
      resolve();
    };
    u.onend = done;
    u.onerror = done;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });

export const stopSpeaking = (): void => {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
};

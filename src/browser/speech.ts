// Głos (syntezator przeglądarki) i słuch (Web Speech API w Chrome/Edge/Safari).
import { isIOS, speechSupport, type SpeechSupport } from './support';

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

/** iPhone/iPad: mikrofon i rozpoznawanie mowy dzielą jedną sesję audio. */
export const onIOS = (): boolean => isIOS({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0 });

/** Czy w tej przeglądarce zadziała rozpoznawanie mowy (zob. support.ts). */
export const speechSupportHere = (): SpeechSupport =>
  speechSupport({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    hasRecognition: RecognitionImpl !== undefined,
  });

/** Odmowa mikrofonu ('not-allowed') albo usługi rozpoznawania ('service-not-allowed'); kod w message. */
export class MicrophoneDenied extends Error {}

// Chrome kończy nasłuch sam po kilku sekundach ciszy; dłuższy brak zdarzeń to zawieszenie.
const WATCHDOG_MS = 10000;

/** Dziennik zdarzeń w konsoli (filtr: [bv]) — do diagnozy zacięć. */
export const log = (...args: unknown[]): void => console.info('[bv]', ...args);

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
    let restarted = false;
    // Chrome potrafi „zawisnąć” (zwłaszcza przy słuchawkach Bluetooth) — nasłuch trwa,
    // ale nie przychodzi ani wynik, ani koniec.
    // Zwracamy wtedy pustą wypowiedź — Sesja powie „Nie zrozumiałem, powtórz”,
    // więc ćwiczący (z opaską na oczach) wie, że trzeba powiedzieć jeszcze raz.
    const watchdog = setTimeout(() => {
      log('watchdog: nasłuch zawisł, proszę o powtórzenie');
      finish(() => resolveFn([]));
      rec.abort();
    }, WATCHDOG_MS);
    const restart = () => {
      clearTimeout(watchdog);
      if (got || settled || restarted || current !== rec) return;
      restarted = true;
      // Cisza albo chwilowy błąd — słuchamy dalej (z przerwą po błędach sieci).
      setTimeout(start, failures > 0 ? Math.min(5000, 500 * failures) : 100);
    };
    rec.onresult = (e) => {
      clearTimeout(watchdog);
      const first = e.results[0];
      const alts = Array.from({ length: first.length }, (_, i) => first[i].transcript);
      log('usłyszane:', alts);
      got = true;
      failures = 0;
      finish(() => resolveFn(alts));
    };
    rec.onerror = (e) => {
      if (e.error !== 'no-speech') log('błąd rozpoznawania:', e.error);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        clearTimeout(watchdog);
        finish(() => rejectFn(new MicrophoneDenied(e.error)));
      } else if (e.error === 'network' || e.error === 'audio-capture') {
        failures++;
      }
    };
    rec.onend = restart;
    onState?.(true);
    try {
      rec.start();
    } catch (e) {
      // np. InvalidStateError, gdy poprzedni nasłuch jeszcze się nie zamknął
      log('start nasłuchu nieudany, ponawiam:', e);
      failures++;
      restart();
    }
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

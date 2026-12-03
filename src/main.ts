import { BLINDFOLD_PROMPT } from './domain/phrases';
import { EndSession, runLearning, runSession, type Gesture, type Heard, type SessionIO, type SeriesResult } from './domain/session';
import { renderStimulus } from './browser/display';
import { initPointerEffects } from './browser/effects';
import { gestureRecognizer } from './browser/gestures';
import { clearHistory, loadHistory, saveSeries } from './browser/history';
import { runRitual } from './browser/ritual';
import { playCue, playTick, unlockAudio } from './browser/sounds';
import { esc, renderHistory, renderSummary } from './browser/ui';
import { initVoice, listenOnce, MicrophoneDenied, onIOS, speechSupportHere } from './browser/speech';
import { initRecordedVoice, speak, stopSpeaking } from './browser/voice';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const home = $('home');
const stage = $('stage');
const view = $('view');
const summary = $('summary');
const mic = $('mic');
const typedForm = $<HTMLFormElement>('typed');
const typedInput = $<HTMLInputElement>('typed-input');
const warning = $('warning');

const support = speechSupportHere();
/** Tryb klawiatury: bez rozpoznawania mowy (inna przeglądarka) albo ?klawiatura w adresie. */
const keyboardMode = support !== 'ok' || new URLSearchParams(location.search).has('klawiatura');

const LENGTH_KEY = 'blind-vision.seriesLength';
const MODE_KEY = 'blind-vision.mode';
const RITUAL_SECONDS = 6;

const radio = (name: string) => document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`);
const getRadio = (name: string): string => [...radio(name)].find((r) => r.checked)?.value ?? '';
const setRadio = (name: string, value: string | null) => {
  const match = [...radio(name)].find((r) => r.value === value);
  if (match) match.checked = true;
};

setRadio('length', localStorage.getItem(LENGTH_KEY));
setRadio('mode', localStorage.getItem(MODE_KEY));
const syncMode = () => {
  // Długość serii dotyczy tylko Testu — Nauka pokazuje każdy Bodziec raz.
  $('length-label').hidden = getRadio('mode') === 'nauka';
};
radio('mode').forEach((r) => r.addEventListener('change', syncMode));
syncMode();

const renderHome = () => {
  $('history').innerHTML = renderHistory(loadHistory());
  document.getElementById('clear')?.addEventListener('click', () => {
    if (confirm('Usunąć całą historię wyników?')) {
      clearHistory();
      initPointerEffects();
renderHome();
    }
  });
};

const showWarning = (html: string) => {
  warning.innerHTML = html;
  warning.hidden = false;
};

if (support === 'ios-not-safari') {
  const url = location.origin + location.pathname;
  showWarning(`Na iPhonie i iPadzie rozpoznawanie mowy działa tylko w <b>Safari</b> — Chrome i inne
    przeglądarki dostają od iOS odmowę. Otwórz tę stronę w Safari:
    <span class="warning-actions">
      <a class="btn-pill" href="x-safari-${esc(url)}">Otwórz w Safari</a>
      <button class="btn-pill" id="copy-link" type="button">Kopiuj link</button>
    </span>
    <small>Tutaj działa tylko wpisywanie odpowiedzi z klawiatury.</small>`);
  $('copy-link').addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    await navigator.clipboard?.writeText(url).catch(() => {});
    btn.textContent = 'Skopiowane — wklej w Safari';
  });
} else if (support === 'none') {
  showWarning('Ta przeglądarka nie rozpoznaje mowy — użyj <b>Chrome</b>, <b>Edge</b> albo <b>Safari</b>. Na razie działa tryb wpisywania odpowiedzi z klawiatury.');
} else if (keyboardMode) {
  showWarning('Tryb klawiatury (<code>?klawiatura</code>): odpowiedzi wpisujesz zamiast mówić.');
}

// --- Sesja ---

let endRequested = false;
let cancelListening: (() => void) | null = null;

/** Czy Ćwiczący przerwał Sesję — sprawdza i od razu kasuje (przerwanie działa raz). */
const consumeEnd = (): boolean => {
  const was = endRequested;
  endRequested = false;
  return was;
};

const requestEnd = () => {
  endRequested = true;
  stopSpeaking();
  cancelListening?.();
};

const listenByVoice = async (): Promise<string[]> => {
  const handle = listenOnce('pl-PL', (on) => mic.classList.toggle('on', on));
  cancelListening = handle.cancel;
  try {
    return await handle.result;
  } finally {
    cancelListening = null;
  }
};

const listenByKeyboard = (): Promise<string[]> =>
  new Promise((resolve) => {
    typedForm.hidden = false;
    typedInput.value = '';
    typedInput.focus();
    mic.classList.add('on');
    const done = (value: string[]) => {
      typedForm.removeEventListener('submit', onSubmit);
      typedForm.hidden = true;
      mic.classList.remove('on');
      cancelListening = null;
      resolve(value);
    };
    const onSubmit = (e: Event) => {
      e.preventDefault();
      done([typedInput.value]);
    };
    typedForm.addEventListener('submit', onSubmit);
    cancelListening = () => done([]);
  });

// --- Gesty: stuknięcie w ekran albo spacja ---
// Przytrzymanie kończy od razu (jak Esc). Stuknięcie i podwójne trafiają do nasłuchu;
// gest w trakcie mówienia czeka na najbliższy nasłuch, ale przepada przy nowym Bodźcu.

let gestureWaiter: ((g: Gesture) => void) | null = null;
let pendingGesture: Gesture | null = null;

const onGesture = (g: Gesture) => {
  if (stage.hidden) return;
  if (g === 'hold') return requestEnd();
  if (gestureWaiter) gestureWaiter(g);
  else pendingGesture = g;
};
const gestures = gestureRecognizer(onGesture);

stage.addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement).closest('form')) return;
  e.preventDefault();
  gestures.down();
});
stage.addEventListener('pointerup', () => gestures.up());
stage.addEventListener('pointercancel', () => gestures.reset());
stage.addEventListener('contextmenu', (e) => e.preventDefault());

const isSpaceGesture = (e: KeyboardEvent) =>
  e.key === ' ' && !stage.hidden && !(e.target instanceof Element && e.target.closest('input, textarea'));

const io: SessionIO = {
  show: (s) => {
    pendingGesture = null;
    renderStimulus(view, s);
  },
  // Po przerwaniu (przytrzymanie, Esc) pierwsze wywołanie IO kończy Sesję; jej zamknięcie
  // („Koniec sesji. Podsumowanie…”) idzie już normalnie — Ćwiczący w opasce je słyszy.
  say: async (text) => {
    if (consumeEnd()) throw new EndSession();
    await speak(text);
  },
  cue: async (c) => {
    if (consumeEnd()) throw new EndSession();
    await playCue(c);
  },
  pause: async (ms) => {
    if (consumeEnd()) throw new EndSession();
    await new Promise((r) => setTimeout(r, ms));
  },
  listen: async (): Promise<Heard> => {
    if (consumeEnd()) return ['koniec'];
    if (pendingGesture) {
      const g = pendingGesture;
      pendingGesture = null;
      return g;
    }
    const gesture = new Promise<Gesture>((r) => (gestureWaiter = r));
    const heard = await Promise.race([keyboardMode ? listenByKeyboard() : listenByVoice(), gesture]);
    gestureWaiter = null;
    if (typeof heard === 'string') cancelListening?.(); // gest wygrał — zamykamy nasłuch
    return consumeEnd() ? ['koniec'] : heard;
  },
};

const start = async () => {
  unlockAudio();
  const learning = getRadio('mode') === 'nauka';
  const seriesLength = Number(getRadio('length')) || 10;
  localStorage.setItem(LENGTH_KEY, String(seriesLength));
  localStorage.setItem(MODE_KEY, learning ? 'nauka' : 'test');
  warning.hidden = true;

  let micStream: MediaStream | null = null;
  if (!keyboardMode) {
    try {
      // Pytamy o mikrofon od razu, póki użytkownik jeszcze widzi ekran, i trzymamy go
      // otwartego przez całą Sesję: słuchawki Bluetooth przełączają się wtedy w tryb
      // z mikrofonem raz, a nie przy każdej Próbie (przełączanie gubiło nasłuch).
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (onIOS()) {
        // iOS: otwarty strumień i rozpoznawanie mowy walczą o jedną sesję audio (a głos
        // przełącza się na cichy głośnik rozmów). Tu chodzi tylko o zgodę — zwalniamy go.
        micStream.getTracks().forEach((t) => t.stop());
        micStream = null;
      }
    } catch {
      showWarning('Brak dostępu do mikrofonu. Zezwól na mikrofon dla tej strony (ikona kłódki przy adresie) i spróbuj ponownie.');
      starting = false;
      return;
    }
  }
  const [recorded, synth] = await Promise.all([initRecordedVoice(), initVoice()]);
  if (!recorded) console.warn('Brak nagrań głosu (npm run voice) — mówi syntezator przeglądarki.');
  if (!recorded && !synth) console.warn('Nie znaleziono polskiego głosu syntezatora — użyję domyślnego.');

  endRequested = false;
  await document.documentElement.requestFullscreen?.().catch(() => {});
  const wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);

  // Oko się zamyka, ekran gaśnie, potem odliczanie na założenie opaski.
  iris.classList.add('closing');
  document.body.classList.add('dimming');
  await new Promise((r) => setTimeout(r, 900));
  home.hidden = true;
  summary.hidden = true;
  const outcome = await runRitual($('ritual'), RITUAL_SECONDS, {
    speak: () => speak(BLINDFOLD_PROMPT),
    tick: (last) => playTick(last),
  });
  iris.classList.remove('closing');
  document.body.classList.remove('dimming');
  if (outcome === 'cancel') {
    stopSpeaking();
    micStream?.getTracks().forEach((t) => t.stop());
    await wakeLock?.release().catch(() => {});
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    home.hidden = false;
    starting = false;
    return;
  }
  stopSpeaking();
  gestures.reset();
  pendingGesture = null;
  stage.hidden = false;
  renderStimulus(view, null);

  let result: SeriesResult[] = [];
  let failed = false;
  try {
    if (learning) await runLearning(io);
    else result = await runSession(io, { seriesLength, onSeriesComplete: saveSeries });
  } catch (e) {
    failed = true;
    if (e instanceof MicrophoneDenied && e.message === 'service-not-allowed') {
      showWarning(`Przeglądarka odmówiła usługi rozpoznawania mowy. Na iPhonie działa ona tylko w <b>Safari</b>
        i wymaga włączonego dyktowania: <b>Ustawienia → Ogólne → Klawiatura → Dyktowanie</b>.`);
    } else if (e instanceof MicrophoneDenied) {
      showWarning('Przeglądarka zablokowała mikrofon w trakcie sesji. Zezwól na mikrofon i zacznij od nowa.');
    } else {
      console.error(e);
      showWarning(`Błąd: ${esc(String(e))}`);
    }
  } finally {
    micStream?.getTracks().forEach((t) => t.stop());
    await wakeLock?.release().catch(() => {});
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    stage.hidden = true;
    mic.classList.remove('on');
  }

  starting = false;
  if (failed || learning) {
    home.hidden = false;
    initPointerEffects();
renderHome();
    return;
  }
  $('summary-body').innerHTML = renderSummary(result);
  summary.hidden = false;
};

const iris = $('start');
let starting = false;
const startOnce = () => {
  if (starting) return;
  starting = true;
  void start().catch((e) => {
    console.error(e);
    starting = false;
  });
};
iris.addEventListener('click', startOnce);
$('back').addEventListener('click', () => {
  summary.hidden = true;
  home.hidden = false;
  initPointerEffects();
renderHome();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !stage.hidden) requestEnd();
  if (isSpaceGesture(e)) {
    e.preventDefault();
    gestures.down();
    return;
  }
  // Spacja na ekranie startowym = Start (poza przyciskami i polami, które obsługują ją same).
  const onControl = e.target instanceof Element && e.target.closest('button, input, summary, select, textarea');
  if (e.key === ' ' && !home.hidden && !starting && !onControl) {
    e.preventDefault();
    startOnce();
  }
});
document.addEventListener('keyup', (e) => {
  if (isSpaceGesture(e)) gestures.up();
});
// Wyjście z pełnego ekranu (Esc w Chrome) też kończy sesję.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && !stage.hidden) requestEnd();
});

initPointerEffects();
renderHome();

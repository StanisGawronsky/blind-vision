import type { CalmResult } from './domain/calm';
import type { ExerciseId } from './domain/exercises';
import { pausable } from './domain/pause';
import { BLINDFOLD_PROMPT, PAUSED_PROMPT, RESUMED_PROMPT } from './domain/phrases';
import { protocolPlan, protocolStage, runCalmSession, runProtocol, stageName, STAGES, type StageId } from './domain/protocol';
import { EndSession, runLearning, runSession, type Gesture, type Heard, type SessionIO, type SeriesResult } from './domain/session';
import { renderStimulus } from './browser/display';
import { initPointerEffects } from './browser/effects';
import { gestureRecognizer } from './browser/gestures';
import { clearHistory, loadCalm, loadHistory, saveCalm, saveSeries } from './browser/history';
import { loadOfflineModel, openOfflineEar, type OfflineEar } from './browser/offline-speech';
import { runRitual } from './browser/ritual';
import { duckMusic, startMusic, stopMusic } from './browser/music';
import { playCue, playTick, unlockAudio } from './browser/sounds';
import { esc, renderFreePicker, renderHistory, renderIntro, renderProtocol, renderSummary } from './browser/ui';
import { initVoice, listenOnce, MicrophoneDenied, speechSupportHere } from './browser/speech';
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

const params = new URLSearchParams(location.search);
/**
 * Skąd słuch: wbudowane rozpoznawanie przeglądarki (Chrome na komputerze i Androidzie,
 * Safari) albo własny model offline — tam, gdzie wbudowanego brak (Chrome na iPhonie,
 * Firefox). `?offline` wymusza model offline, do prób.
 */
const engine: 'web' | 'offline' = speechSupportHere() === 'ok' && !params.has('offline') ? 'web' : 'offline';
const offlineCapable =
  typeof WebAssembly === 'object' && typeof Worker === 'function' && !!navigator.mediaDevices?.getUserMedia;
/** Tryb klawiatury: ?klawiatura w adresie albo przeglądarka bez żadnego sposobu na słuch. */
const keyboardMode = params.has('klawiatura') || (engine === 'offline' && !offlineCapable);

const LENGTH_KEY = 'blind-vision.seriesLength';
const MODE_KEY = 'blind-vision.mode';
/** Co ostatnio wybrano w Wolnym wyborze (Wyciszenie albo Ćwiczenie). */
const TARGET_KEY = 'blind-vision.target';
/** Muzyka transu w Protokole i Wyciszeniu: domyślnie włączona, „0” — wyłączona. */
const MUSIC_KEY = 'blind-vision.music';
const musicOn = () => localStorage.getItem(MUSIC_KEY) !== '0';
const musicToggles = [...document.querySelectorAll<HTMLInputElement>('.music-on')];
const syncMusicToggles = () => musicToggles.forEach((t) => (t.checked = musicOn()));
musicToggles.forEach((t) =>
  t.addEventListener('change', () => {
    localStorage.setItem(MUSIC_KEY, t.checked ? '1' : '0');
    syncMusicToggles();
  }),
);
syncMusicToggles();
/** Czy krótkie wprowadzenie głosem już padło (mówimy je tylko przed pierwszą Sesją). */
const INTRO_SPOKEN_KEY = 'blind-vision.introSpoken';
const RITUAL_SECONDS = 6;

const radio = (name: string) => document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`);
const getRadio = (name: string): string => [...radio(name)].find((r) => r.checked)?.value ?? '';
const setRadio = (name: string, value: string | null) => {
  const match = [...radio(name)].find((r) => r.value === value);
  if (match) match.checked = true;
};

setRadio('length', localStorage.getItem(LENGTH_KEY));
setRadio('mode', localStorage.getItem(MODE_KEY));

const isStage = (v: string | null): v is StageId => STAGES.includes(v as StageId);
const target = (): StageId => {
  const picked = getRadio('target');
  return isStage(picked) ? picked : 'swiatlo';
};
const syncMode = () => {
  // Wyciszenie nie ma Trybu ani Serii; długość Serii dotyczy tylko Testu.
  $('ex-pick').closest<HTMLElement>('.free')!.dataset.target = target();
  $('length-label').hidden = getRadio('mode') === 'nauka';
};
radio('mode').forEach((r) => r.addEventListener('change', syncMode));

$('intro-body').innerHTML = renderIntro();

// --- Menu i widoki ekranu startowego: Protokół (domyślny), Ćwiczenia, Statystyki… ---

type View = 'protokol' | 'cwiczenia' | 'statystyki' | 'jak' | 'komendy';
const menuBtn = $('menu-btn');
const menu = $('menu');
let currentView: View = 'protokol';

const setMenu = (open: boolean) => {
  menu.hidden = !open;
  menuBtn.setAttribute('aria-expanded', String(open));
};
const showView = (v: View) => {
  currentView = v;
  document.querySelectorAll<HTMLElement>('#home .view').forEach((el) => (el.hidden = el.dataset.view !== v));
  menu.querySelectorAll('button').forEach((b) =>
    b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'),
  );
  setMenu(false);
  window.scrollTo({ top: 0 });
};
menuBtn.addEventListener('click', () => setMenu(menu.hidden));
document.querySelectorAll<HTMLElement>('[data-go]').forEach((b) =>
  b.addEventListener('click', () => showView(b.dataset.go as View)),
);
document.addEventListener('click', (e) => {
  if (!menu.hidden && !(e.target as Element).closest('#menu, #menu-btn')) setMenu(false);
});
showView('protokol');

const renderHome = () => {
  const history = loadHistory();
  const calm = loadCalm();
  $('protocol-plan').innerHTML = renderProtocol(protocolPlan(history, calm));
  $('first-time').hidden = history.length > 0 || calm.length > 0;
  const stored = localStorage.getItem(TARGET_KEY);
  $('ex-pick').innerHTML =
    '<legend class="sr-only">Ćwiczenie</legend>' + renderFreePicker(history, calm, isStage(stored) ? stored : 'swiatlo');
  radio('target').forEach((r) => r.addEventListener('change', syncMode));
  syncMode();
  $('history').innerHTML = renderHistory(history, calm);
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

if (params.has('klawiatura')) {
  showWarning('Tryb klawiatury (<code>?klawiatura</code>): odpowiedzi wpisujesz zamiast mówić.');
} else if (keyboardMode) {
  showWarning('Ta przeglądarka nie potrafi rozpoznawać mowy — działa tylko wpisywanie odpowiedzi z klawiatury.');
}

// --- Rozpoznawanie offline: model wczytuje się od razu, żeby był gotowy na Start ---

const speechStatus = $('speech-status');
const setSpeechStatus = (text: string, state: 'loading' | 'ready' | 'error') => {
  speechStatus.textContent = text;
  speechStatus.dataset.state = state;
  speechStatus.hidden = false;
};

if (engine === 'offline' && !keyboardMode) {
  setSpeechStatus('Wczytuję rozpoznawanie mowy (ok. 50 MB, tylko za pierwszym razem)…', 'loading');
  loadOfflineModel().then(
    () => setSpeechStatus('Rozpoznawanie mowy w telefonie gotowe', 'ready'),
    (e) => {
      console.error(e);
      setSpeechStatus('Nie udało się wczytać rozpoznawania mowy — sprawdź internet i odśwież stronę', 'error');
    },
  );
}

/** Słuch offline na czas Sesji (null: wbudowane rozpoznawanie albo klawiatura). */
let ear: OfflineEar | null = null;

// --- Sesja ---

let endRequested = false;
let cancelListening: (() => void) | null = null;
/** Budzi trwającą ciszę (Wyciszenie ma przerwy do minuty) — przerwanie działa od razu. */
let wakePause: (() => void) | null = null;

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
  wakePause?.();
};

const listenByVoice = async (exercise?: ExerciseId): Promise<string[]> => {
  const onState = (on: boolean) => mic.classList.toggle('on', on);
  const handle = ear ? ear.listen(exercise, onState) : listenOnce('pl-PL', onState);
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
// Przytrzymanie wstrzymuje Sesję (jak Esc); w Pauzie stuknięcie wznawia, a przytrzymanie
// kończy. Stuknięcie i podwójne trafiają do nasłuchu; gest w trakcie mówienia czeka na
// najbliższy nasłuch, ale przepada przy nowym Bodźcu.

let gestureWaiter: ((g: Gesture) => void) | null = null;
let pendingGesture: Gesture | null = null;

const onGesture = (g: Gesture) => {
  if (stage.hidden) return;
  if (resuming) return g === 'hold' ? pauseSession() : undefined;
  if (pauseControl.paused) return g === 'hold' ? endFromPause() : void resumeSession();
  if (g === 'hold') return pauseSession();
  if (gestureWaiter) gestureWaiter(g);
  else pendingGesture = g;
};
const gestures = gestureRecognizer(onGesture);

stage.addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement).closest('form, button, label')) return; // przyciski Pauzy to nie gesty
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
    stage.classList.toggle('idle', !s); // bez Bodźca — ambientowe tło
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
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      wakePause = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    wakePause = null;
    if (consumeEnd()) throw new EndSession();
  },
  listen: async (exercise): Promise<Heard> => {
    if (consumeEnd()) return ['koniec'];
    if (pendingGesture) {
      const g = pendingGesture;
      pendingGesture = null;
      return g;
    }
    const gesture = new Promise<Gesture>((r) => (gestureWaiter = r));
    duckMusic(true); // mniej muzyki w mikrofonie
    const heard = await Promise.race([keyboardMode ? listenByKeyboard() : listenByVoice(exercise), gesture]).finally(
      () => duckMusic(false),
    );
    gestureWaiter = null;
    if (typeof heard === 'string') cancelListening?.(); // gest wygrał — zamykamy nasłuch
    return consumeEnd() ? ['koniec'] : heard;
  },
};

// --- Pauza: zatrzymanie Sesji w dowolnej chwili i wznowienie w tym samym miejscu ---

const { io: sessionIO, control: pauseControl } = pausable(io, {
  interrupt: () => {
    stopSpeaking();
    cancelListening?.();
    wakePause?.();
  },
});

const pausedPanel = $('paused');
/** Czy trwa Sesja (od końca odliczania do zamknięcia) — tylko wtedy jest co wstrzymać. */
let inSession = false;
/** Czy ta Sesja ma muzykę transu (Protokół, Wyciszenie) i czy właśnie gra. */
let musicEligible = false;
let sessionMusic = false;
/** Trwa „Wznawiam.” — Sesja ruszy, gdy padnie. */
let resuming = false;
let wakeLock: WakeLockSentinel | null = null;

const keepAwake = async () => {
  if (!wakeLock || wakeLock.released) wakeLock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
};

const showPaused = (on: boolean) => {
  pausedPanel.hidden = !on;
  stage.classList.toggle('paused', on);
};

/** Przytrzymanie, Esc, wyjście z pełnego ekranu albo z aplikacji: Pauza zamiast końca. */
const pauseSession = () => {
  if (!inSession || (pauseControl.paused && !resuming)) return;
  resuming = false;
  pauseControl.pause();
  stopSpeaking(); // także „Wznawiam.”, jeśli pauza przyszła w trakcie
  mic.classList.remove('on');
  showPaused(true);
  if (sessionMusic) stopMusic(1.5);
  sessionMusic = false;
  void speak(PAUSED_PROMPT);
};

const resumeSession = async () => {
  if (!inSession || !pauseControl.paused || resuming) return;
  resuming = true;
  showPaused(false);
  unlockAudio();
  if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.().catch(() => {});
  await keepAwake();
  sessionMusic = musicEligible && musicOn();
  if (sessionMusic) startMusic(3);
  stopSpeaking();
  await speak(RESUMED_PROMPT);
  if (!resuming) return; // w międzyczasie znów pauza
  resuming = false;
  pauseControl.resume();
};

/** Zakończenie z Pauzy: Sesja zamyka się jak po „koniec” (zapis, „Koniec sesji”, podsumowanie). */
const endFromPause = () => {
  if (!inSession || !pauseControl.paused) return;
  resuming = false;
  showPaused(false);
  requestEnd();
  pauseControl.resume({ recap: false });
};

$('pause-btn').addEventListener('click', pauseSession);
$('resume').addEventListener('click', () => void resumeSession());
$('end-session').addEventListener('click', endFromPause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseSession();
});

/** Protokół (prowadzony) albo Wolny wybór (Ćwiczenie lub Wyciszenie z menu). */
type StartKind = 'protocol' | 'free';

const start = async (kind: StartKind) => {
  unlockAudio();
  const picked = target();
  const learning = kind === 'free' && picked !== 'wyciszenie' && getRadio('mode') === 'nauka';
  const seriesLength = Number(getRadio('length')) || 10;
  if (kind === 'free') {
    localStorage.setItem(LENGTH_KEY, String(seriesLength));
    localStorage.setItem(MODE_KEY, getRadio('mode') === 'nauka' ? 'nauka' : 'test');
    localStorage.setItem(TARGET_KEY, picked);
  }
  warning.hidden = true;

  let micStream: MediaStream | null = null;
  if (!keyboardMode) {
    try {
      // Pytamy o mikrofon od razu, póki użytkownik jeszcze widzi ekran.
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (engine === 'web') {
        // Wbudowane rozpoznawanie samo otwiera mikrofon przy każdym nasłuchu. Drugi, równoległy
        // strumień przełączał telefon w tryb rozmowy: głos lektora cichł, a rozpoznawanie
        // piszczało przy starcie. Tu chodzi tylko o zgodę — zwalniamy go od razu.
        // (Strumienia słucha tylko model offline.)
        micStream.getTracks().forEach((t) => t.stop());
        micStream = null;
      }
    } catch {
      showWarning('Brak dostępu do mikrofonu. Zezwól na mikrofon dla tej strony (ikona kłódki przy adresie) i spróbuj ponownie.');
      starting = false;
      return;
    }
  }
  if (engine === 'offline' && micStream) {
    // Czekamy na model jeszcze przed opaską — potem Ćwiczący już nie widzi ekranu.
    try {
      ear = await openOfflineEar(micStream);
    } catch (e) {
      console.error(e);
      showWarning('Nie udało się uruchomić rozpoznawania mowy w telefonie. Sprawdź internet i odśwież stronę.');
      micStream.getTracks().forEach((t) => t.stop());
      starting = false;
      return;
    }
  }
  const [recorded, synth] = await Promise.all([initRecordedVoice(), initVoice()]);
  if (!recorded) console.warn('Brak nagrań głosu (npm run voice) — mówi syntezator przeglądarki.');
  if (!recorded && !synth) console.warn('Nie znaleziono polskiego głosu syntezatora — użyję domyślnego.');

  endRequested = false;
  await document.documentElement.requestFullscreen?.().catch(() => {});
  await keepAwake();

  // Oko się zamyka, ekran gaśnie, potem odliczanie na założenie opaski.
  iris.classList.add('closing');
  document.body.classList.add('dimming');
  await new Promise((r) => setTimeout(r, 900));
  home.hidden = true;
  summary.hidden = true;
  // Muzyka transu wchodzi razem z odliczaniem: Protokół i Wyciszenie, nie zwykłe Serie.
  musicEligible = kind === 'protocol' || picked === 'wyciszenie';
  sessionMusic = musicEligible && musicOn();
  if (sessionMusic) startMusic();
  const outcome = await runRitual($('ritual'), RITUAL_SECONDS, {
    speak: () => speak(BLINDFOLD_PROMPT),
    tick: (last) => playTick(last),
  });
  iris.classList.remove('closing');
  document.body.classList.remove('dimming');
  if (outcome === 'cancel') {
    stopSpeaking();
    stopMusic(1);
    ear?.close();
    ear = null;
    micStream?.getTracks().forEach((t) => t.stop());
    await wakeLock?.release().catch(() => {});
    wakeLock = null;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    home.hidden = false;
    starting = false;
    return;
  }
  stopSpeaking();
  gestures.reset();
  pendingGesture = null;
  const sessionHistory = loadHistory();
  $('paused-what').textContent =
    kind === 'protocol'
      ? `Protokół · ${stageName(protocolStage(sessionHistory, loadCalm()))}`
      : stageName(picked) + (learning ? ' · nauka' : '');
  stage.dataset.music = musicEligible ? 'yes' : 'no';
  showPaused(false);
  stage.hidden = false;
  io.show(null);
  inSession = true;

  let result: SeriesResult[] = [];
  let calm: CalmResult | null = null;
  let failed = false;
  try {
    const intro = !localStorage.getItem(INTRO_SPOKEN_KEY);
    localStorage.setItem(INTRO_SPOKEN_KEY, '1');
    const history = sessionHistory;
    if (kind === 'protocol') {
      const r = await runProtocol(sessionIO, {
        history,
        calm: loadCalm(),
        intro,
        onSeriesComplete: saveSeries,
        onCalmComplete: saveCalm,
      });
      result = r.series;
      calm = r.calm;
    } else if (picked === 'wyciszenie') {
      calm = await runCalmSession(sessionIO, { calm: loadCalm(), intro, onCalmComplete: saveCalm });
    } else if (learning) {
      await runLearning(sessionIO, { intro, exercise: picked });
    } else {
      result = await runSession(sessionIO, { seriesLength, history, intro, exercise: picked, onSeriesComplete: saveSeries });
    }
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
    inSession = false;
    resuming = false;
    pauseControl.resume({ recap: false }); // na wszelki wypadek: następna Sesja startuje bez pauzy
    showPaused(false);
    stopMusic(5);
    ear?.close();
    ear = null;
    micStream?.getTracks().forEach((t) => t.stop());
    await wakeLock?.release().catch(() => {});
    wakeLock = null;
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
  // W podsumowaniu tylko pełne Wyciszenie — krótkie jest wstępem do Serii.
  $('summary-body').innerHTML = renderSummary(result, calm?.kind === 'full' ? calm : null);
  summary.hidden = false;
};

const iris = $('start');
let starting = false;
const startOnce = (kind: StartKind) => {
  if (starting) return;
  starting = true;
  void start(kind).catch((e) => {
    console.error(e);
    starting = false;
  });
};
iris.addEventListener('click', () => startOnce('protocol'));
$('start-free').addEventListener('click', () => startOnce('free'));
$('back').addEventListener('click', () => {
  summary.hidden = true;
  home.hidden = false;
  initPointerEffects();
  renderHome();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !stage.hidden) {
    if (pauseControl.paused && !resuming) endFromPause();
    else pauseSession();
  }
  if (e.key === 'Escape' && !menu.hidden) setMenu(false);
  if (isSpaceGesture(e)) {
    e.preventDefault();
    gestures.down();
    return;
  }
  // Spacja na ekranie startowym = Start (poza przyciskami i polami, które obsługują ją same).
  const onControl = e.target instanceof Element && e.target.closest('button, input, summary, select, textarea');
  if (e.key === ' ' && !home.hidden && !starting && !onControl && menu.hidden) {
    if (currentView === 'protokol') startOnce('protocol');
    else if (currentView === 'cwiczenia') startOnce('free');
    else return;
    e.preventDefault();
  }
});
document.addEventListener('keyup', (e) => {
  if (isSpaceGesture(e)) gestures.up();
});
// Wyjście z pełnego ekranu (Esc w Chrome, gest „wstecz” w telefonie) wstrzymuje Sesję.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) pauseSession();
});

initPointerEffects();
renderHome();

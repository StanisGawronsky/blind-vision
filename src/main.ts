import { EXERCISES } from './domain/exercises';
import { confusions } from './domain/report';
import { hits, runSession, type SessionIO, type SeriesResult } from './domain/session';
import { renderStimulus } from './browser/display';
import { clearHistory, loadHistory, saveSeries } from './browser/history';
import { playCue, unlockAudio } from './browser/sounds';
import { initVoice, listenOnce, MicrophoneDenied, recognitionSupported } from './browser/speech';
import { initRecordedVoice, speak, stopSpeaking } from './browser/voice';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const home = $('home');
const stage = $('stage');
const view = $('view');
const summary = $('summary');
const mic = $('mic');
const typedForm = $<HTMLFormElement>('typed');
const typedInput = $<HTMLInputElement>('typed-input');
const lengthSelect = $<HTMLSelectElement>('length');
const warning = $('warning');

/** Tryb klawiatury: bez rozpoznawania mowy (inna przeglądarka) albo ?klawiatura w adresie. */
const keyboardMode = !recognitionSupported() || new URLSearchParams(location.search).has('klawiatura');

const LENGTH_KEY = 'blind-vision.seriesLength';
lengthSelect.value = localStorage.getItem(LENGTH_KEY) ?? '10';

const exerciseName = (id: string) => EXERCISES.find((e) => e.id === id)?.name ?? id;
const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const seriesTable = (series: SeriesResult[], withDate: boolean): string => {
  if (series.length === 0) return '<p class="empty">Brak serii.</p>';
  const rows = series
    .map((s) => {
      const date = new Date(s.startedAt).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
      const pct = s.trials.length ? Math.round((100 * hits(s)) / s.trials.length) : 0;
      const partial = s.trials.length < s.planned ? ' (przerwana)' : '';
      return `<tr>${withDate ? `<td>${date}</td>` : ''}<td>${exerciseName(s.exerciseId)}${partial}</td>
        <td class="num">${hits(s)} / ${s.trials.length}</td><td class="num">${pct}%</td></tr>`;
    })
    .join('');
  return `<table><thead><tr>${withDate ? '<th>Data</th>' : ''}<th>Ćwiczenie</th><th>Wynik</th><th>%</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
};

const confusionTable = (series: SeriesResult[]): string => {
  const list = confusions(series);
  if (list.length === 0) return '<p class="empty">Brak pomyłek.</p>';
  const rows = list
    .map((c) => `<tr><td>${c.exercise}</td><td>${escapeHtml(c.shown)}</td><td>→ ${escapeHtml(c.answered)}</td><td class="num">${c.count}×</td></tr>`)
    .join('');
  return `<table><thead><tr><th>Ćwiczenie</th><th>Było</th><th>Powiedziałeś</th><th>Ile</th></tr></thead><tbody>${rows}</tbody></table>`;
};

const renderHome = () => {
  const all = loadHistory();
  const recent = all.slice(-15).reverse();
  $('history').innerHTML = all.length
    ? `${seriesTable(recent, true)}<h2 style="margin-top:20px">Najczęstsze pomyłki</h2>${confusionTable(all)}
       <button class="link" id="clear">Wyczyść historię</button>`
    : '<p class="empty">Jeszcze nie było żadnej serii.</p>';
  document.getElementById('clear')?.addEventListener('click', () => {
    if (confirm('Usunąć całą historię wyników?')) {
      clearHistory();
      renderHome();
    }
  });
};

const showWarning = (html: string) => {
  warning.innerHTML = html;
  warning.hidden = false;
};

if (!recognitionSupported()) {
  showWarning('Ta przeglądarka nie rozpoznaje mowy — użyj <b>Chrome</b> lub <b>Edge</b>. Na razie działa tryb wpisywania odpowiedzi z klawiatury.');
} else if (keyboardMode) {
  showWarning('Tryb klawiatury (<code>?klawiatura</code>): odpowiedzi wpisujesz zamiast mówić.');
}

// --- Sesja ---

let endRequested = false;
let cancelListening: (() => void) | null = null;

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

const io: SessionIO = {
  show: (s) => renderStimulus(view, s),
  say: (text) => (endRequested ? Promise.resolve() : speak(text)),
  cue: (c) => (endRequested ? Promise.resolve() : playCue(c)),
  pause: (ms) => new Promise((r) => setTimeout(r, endRequested ? 0 : ms)),
  listen: async () => {
    if (endRequested) return ['koniec'];
    const said = await (keyboardMode ? listenByKeyboard() : listenByVoice());
    return endRequested ? ['koniec'] : said;
  },
};

const start = async () => {
  unlockAudio();
  localStorage.setItem(LENGTH_KEY, lengthSelect.value);
  warning.hidden = true;

  if (!keyboardMode) {
    try {
      // Pytamy o mikrofon od razu, póki użytkownik jeszcze widzi ekran.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      showWarning('Brak dostępu do mikrofonu. Zezwól na mikrofon dla tej strony (ikona kłódki przy adresie) i spróbuj ponownie.');
      return;
    }
  }
  const [recorded, synth] = await Promise.all([initRecordedVoice(), initVoice()]);
  if (!recorded) console.warn('Brak nagrań głosu (npm run voice) — mówi syntezator przeglądarki.');
  if (!recorded && !synth) console.warn('Nie znaleziono polskiego głosu syntezatora — użyję domyślnego.');

  endRequested = false;
  home.hidden = true;
  summary.hidden = true;
  stage.hidden = false;
  renderStimulus(view, null);
  await document.documentElement.requestFullscreen?.().catch(() => {});
  const wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);

  let result: SeriesResult[] = [];
  let failed = false;
  try {
    result = await runSession(io, { seriesLength: Number(lengthSelect.value), onSeriesComplete: saveSeries });
  } catch (e) {
    failed = true;
    if (e instanceof MicrophoneDenied) {
      showWarning('Przeglądarka zablokowała mikrofon w trakcie sesji. Zezwól na mikrofon i zacznij od nowa.');
    } else {
      console.error(e);
      showWarning(`Błąd: ${escapeHtml(String(e))}`);
    }
  } finally {
    await wakeLock?.release().catch(() => {});
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    stage.hidden = true;
    mic.classList.remove('on');
  }

  if (failed) {
    home.hidden = false;
    renderHome();
    return;
  }
  $('summary-body').innerHTML = `<section class="card"><h2>Serie</h2>${seriesTable(result, false)}</section>
    <section class="card"><h2>Pomyłki</h2>${confusionTable(result)}</section>`;
  summary.hidden = false;
};

$('start').addEventListener('click', () => void start());
$('back').addEventListener('click', () => {
  summary.hidden = true;
  home.hidden = false;
  renderHome();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !stage.hidden) requestEnd();
});
// Wyjście z pełnego ekranu (Esc w Chrome) też kończy sesję.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && !stage.hidden) requestEnd();
});

renderHome();

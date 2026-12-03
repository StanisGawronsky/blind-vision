// Widoki historii i podsumowania: kafle statystyk, oś czasu serii, wskaźniki kołowe,
// pomyłki pokazane prawdziwymi próbkami kolorów, kształtami i literami.
import { calmPassed, CALM_ATTEMPTS_TO_PASS, type CalmResult } from '../domain/calm';
import { EXERCISES, exerciseById, type Exercise } from '../domain/exercises';
import { INTRO, INTRO_SOURCE } from '../domain/intro';
import { choicesOf, progressOf } from '../domain/progress';
import { STAGES, stageName, type ProtocolPlan, type StageId } from '../domain/protocol';
import { chanceRate, confusions, hitRate, summarizeByExercise } from '../domain/report';
import { hits, type SeriesResult } from '../domain/session';
import { shapeSvg } from './display';

export const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const pct = (x: number): number => Math.round(x * 100);
const stimuli = new Map(EXERCISES.flatMap((e) => e.stimuli.map((s) => [s.id, s] as const)));
const exerciseName = (id: string): string => EXERCISES.find((e) => e.id === id)?.name ?? id;

/** „poziom 2 z 4” (albo nic, gdy Ćwiczenie ma jeden Poziom). */
const levelOf = (exercise: Exercise | undefined, choices: number): string => {
  if (!exercise || exercise.levels.length < 2) return '';
  const i = exercise.levels.indexOf(choices);
  return i < 0 ? '' : `poziom ${i + 1} z ${exercise.levels.length}`;
};

/** Karta Protokołu: Etapy, dzisiejszy Etap i co zrobić krok po kroku. */
export const renderProtocol = (plan: ProtocolPlan): string => `
  <div class="label">Protokół · etap ${plan.index + 1} z ${plan.stages.length}</div>
  <ol class="stages">${plan.stages
    .map((s) => `<li data-state="${s.state}" data-ex="${s.id}"><i></i>${esc(s.name)}</li>`)
    .join('')}</ol>
  <h2 class="today">Dziś: ${esc(plan.title)}${plan.level ? ` <small>${esc(plan.level)}</small>` : ''}</h2>
  <ol class="today-steps">${plan.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>`;

const fullCalms = (calm: CalmResult[]) => calm.filter((c) => c.kind === 'full');

/** Kafelki Wolnego wyboru: Wyciszenie i Ćwiczenia z bieżącym Poziomem. */
export const renderFreePicker = (history: SeriesResult[], calm: CalmResult[], selected: StageId): string =>
  STAGES.map((id) => {
    let info: string;
    if (id === 'wyciszenie') {
      info = calmPassed(calm) ? 'zaliczone' : 'ok. 10 minut';
    } else {
      const exercise = exerciseById(id);
      const p = progressOf(exercise, history);
      info = p.mastered ? 'opanowane' : levelOf(exercise, p.choices) || 'jeden poziom';
    }
    return `<label data-ex="${id}"><input type="radio" name="target" value="${id}"${id === selected ? ' checked' : ''} />
      <span><b>${esc(stageName(id))}</b><small>${esc(info)}</small></span></label>`;
  }).join('');

/** Kafel Wyciszenia w statystykach. */
const calmTile = (calm: CalmResult[]): string => {
  const full = fullCalms(calm);
  const done = full.filter((c) => c.completed).length;
  const noticed = full.filter((c) => c.noticed).length;
  const passed = calmPassed(calm);
  const status = passed
    ? '<span class="stat-level is-mastered">zaliczone</span>'
    : `<span class="stat-level">${Math.min(done, CALM_ATTEMPTS_TO_PASS)} z ${CALM_ATTEMPTS_TO_PASS}</span>`;
  return `<div class="stat metal" data-ex="wyciszenie" style="--d:0">
    <div class="stat-head"><span class="stat-name">Wyciszenie</span>${status}</div>
    <div class="stat-value">${done}<small>×</small></div>
    <div class="meter"><span class="meter-fill" style="--v:${passed ? 1 : done / CALM_ATTEMPTS_TO_PASS}"></span></div>
    <div class="stat-foot">${full.length ? `pełnych: ${done} · z wrażeniem: ${noticed}` : 'jeszcze bez wyciszenia'}
      · krótkich: ${calm.length - full.length}</div>
  </div>`;
};

/** Wprowadzenie: czym są ćwiczenia, jak podchodzić, jak robić postęp (z podaniem źródła). */
export const renderIntro = (): string =>
  `${INTRO.map(
    (section) => `<section class="intro-section">
      <h3>${esc(section.title)}</h3>
      ${section.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
      ${section.points.length ? `<ul>${section.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    </section>`,
  ).join('')}
  <p class="intro-source">${esc(INTRO_SOURCE.text)}
    <a href="${esc(INTRO_SOURCE.url)}" target="_blank" rel="noopener">daliaburgoin.com</a></p>`;
const when = (iso: string): string =>
  new Date(iso).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Bodziec w miniaturze: próbka koloru, ikona kształtu albo litera. */
export const badge = (id: string): string => {
  const s = stimuli.get(id);
  if (!s) return `<span class="badge"><span class="badge-label">${esc(id)}</span></span>`;
  const v = s.visual;
  const mark =
    v.kind === 'color'
      ? `<span class="swatch" style="--c:${v.css}"></span>`
      : v.kind === 'shape'
        ? `<span class="glyph">${shapeSvg(v.shape, 'glyph-shape')}</span>`
        : `<span class="glyph glyph-letter">${esc(v.char)}</span>`;
  return `<span class="badge">${mark}<span class="badge-label">${esc(s.label)}</span></span>`;
};

const confusionChips = (series: SeriesResult[], limit: number): string => {
  const list = confusions(series).slice(0, limit);
  if (list.length === 0) return '<p class="empty">Bez pomyłek — czysto.</p>';
  return `<div class="chips">${list
    .map(
      (c, i) => `<div class="chip" style="--i:${i}" title="${esc(c.exercise)}: było ${esc(c.shown)}, padło ${esc(c.answered)}">
        ${badge(c.shownId)}<span class="chip-arrow" aria-label="pomylone z">→</span>${badge(c.answeredId)}
        <span class="chip-count">${c.count}×</span></div>`,
    )
    .join('')}</div>`;
};

/** Ekran startowy: kafle Ćwiczeń, oś czasu Serii, najczęstsze Pomyłki. */
export const renderHistory = (all: SeriesResult[], calm: CalmResult[] = []): string => {
  if (all.length === 0 && calm.length === 0) {
    return `<div class="empty-state">
      <div class="empty-orbit" aria-hidden="true"><span></span><span></span><span></span></div>
      <p>Tu pojawią się Twoje serie: wynik każdego ćwiczenia na tle poziomu zgadywania.</p>
      <p class="empty">Zacznij od <b>Protokołu</b>: pierwszy etap to wyciszenie.</p>
    </div>`;
  }

  const tiles = summarizeByExercise(all)
    .map((x, i) => {
      const exercise = EXERCISES[i];
      const progress = progressOf(exercise, all);
      // Bez Prób: Poziom zgadywania bieżącego Poziomu.
      const chance = x.chance ?? 1 / progress.choices;
      const value = x.hitRate === null ? '—' : `${pct(x.hitRate)}<small>%</small>`;
      const above = x.hitRate !== null && x.hitRate > chance;
      const level = progress.mastered
        ? '<span class="stat-level is-mastered">opanowane</span>'
        : levelOf(exercise, progress.choices)
          ? `<span class="stat-level">${levelOf(exercise, progress.choices)}</span>`
          : '';
      return `<div class="stat metal" data-ex="${x.exerciseId}" style="--d:${i + 1}">
        <div class="stat-head"><span class="stat-name">${esc(x.name)}</span>${level}</div>
        <div class="stat-value${above ? ' is-above' : ''}">${value}</div>
        <div class="meter"><span class="meter-fill" style="--v:${x.hitRate ?? 0}"></span>
          <span class="meter-chance" style="--c:${chance}" title="Poziom zgadywania ${pct(chance)}%"></span></div>
        <div class="stat-foot">${x.series ? `${x.series} ${x.series === 1 ? 'seria' : 'serii'} · ${x.trials} prób` : 'jeszcze bez serii'}
          · zgadywanie ${pct(chance)}%</div>
      </div>`;
    })
    .join('');

  const recent = all.slice(-40);
  const bars = recent
    .map((s, i) => {
      const rate = hitRate(s);
      const partial = s.trials.length < s.planned ? ' (przerwana)' : '';
      const level = levelOf(EXERCISES.find((e) => e.id === s.exerciseId), choicesOf(s));
      const tip = `${when(s.startedAt)} · ${exerciseName(s.exerciseId)}${level ? `, ${level}` : ''}${partial} · ${hits(s)}/${s.trials.length} (${pct(rate)}%)`;
      return `<div class="bar" data-ex="${s.exerciseId}" style="--v:${rate};--c:${chanceRate(s)};--i:${i}" title="${esc(tip)}">
        <span class="bar-fill"></span><span class="bar-chance"></span></div>`;
    })
    .join('');

  return `<div class="stats">${calmTile(calm)}${tiles}</div>
    <div class="timeline">
      <div class="timeline-head">
        <span class="label">Ostatnie serie</span>
        <span class="legend">
          ${EXERCISES.map((e) => `<span data-ex="${e.id}"><i></i>${esc(e.name)}</span>`).join('')}
          <span class="legend-chance"><i></i>poziom zgadywania</span>
        </span>
      </div>
      <div class="bars">${bars}</div>
    </div>
    <div class="label">Najczęstsze pomyłki</div>
    ${confusionChips(all, 8)}
    <button class="link" id="clear">Wyczyść historię</button>`;
};

const RING_R = 52;
const RING_C = 2 * Math.PI * RING_R;

const ring = (s: SeriesResult, i: number): string => {
  const rate = hitRate(s);
  const chance = chanceRate(s);
  const partial = s.trials.length < s.planned;
  const level = levelOf(EXERCISES.find((e) => e.id === s.exerciseId), choicesOf(s));
  return `<div class="ring-card metal" data-ex="${s.exerciseId}" style="--d:${i}">
    <svg class="ring" viewBox="0 0 120 120" aria-hidden="true">
      <circle class="ring-track" cx="60" cy="60" r="${RING_R}" />
      <circle class="ring-arc" cx="60" cy="60" r="${RING_R}" transform="rotate(-90 60 60)"
        style="--C:${RING_C};stroke-dasharray:${RING_C};stroke-dashoffset:${RING_C * (1 - rate)}" />
      <line class="ring-chance" x1="60" y1="1" x2="60" y2="15" transform="rotate(${chance * 360} 60 60)" />
    </svg>
    <div class="ring-center"><b>${hits(s)}</b><span>/ ${s.trials.length}</span></div>
    <div class="ring-name">${esc(exerciseName(s.exerciseId))}${partial ? ' <em>przerwana</em>' : ''}</div>
    <div class="ring-foot">${level ? `${level} · ` : ''}${pct(rate)}% · zgadywanie ${pct(chance)}%</div>
  </div>`;
};

/** Karta pełnego Wyciszenia w podsumowaniu. */
/** Pełne Wyciszenie trwa około 10 minut; przerwane pokazuje, ile z nich minęło. */
const CALM_FULL_MIN = 10;

const calmCard = (c: CalmResult, now: Date): string => {
  const elapsed = Math.max(0, (now.getTime() - Date.parse(c.startedAt)) / 60000);
  const minutes = c.completed ? String(CALM_FULL_MIN) : elapsed < 1 ? '<1' : String(Math.round(elapsed));
  const done = c.completed ? 1 : Math.min(1, elapsed / CALM_FULL_MIN);
  const foot =
    c.noticed === true
      ? 'zauważyłeś zmianę w ciemności'
      : c.noticed === false
        ? 'tym razem bez wrażeń — to normalne'
        : 'przerwane';
  return `<div class="ring-card metal" data-ex="wyciszenie" style="--d:0">
    <svg class="ring" viewBox="0 0 120 120" aria-hidden="true">
      <circle class="ring-track" cx="60" cy="60" r="${RING_R}" />
      <circle class="ring-arc" cx="60" cy="60" r="${RING_R}" transform="rotate(-90 60 60)"
        style="--C:${RING_C};stroke-dasharray:${RING_C};stroke-dashoffset:${RING_C * (1 - done)}" />
    </svg>
    <div class="ring-center"><b>${esc(minutes)}</b><span>min</span></div>
    <div class="ring-name">Wyciszenie</div>
    <div class="ring-foot">${foot}</div>
  </div>`;
};

/** Podsumowanie Sesji: pełne Wyciszenie, wskaźnik kołowy dla każdej Serii i Pomyłki tej Sesji. */
export const renderSummary = (
  series: SeriesResult[],
  calm: CalmResult | null = null,
  now: Date = new Date(),
): string => {
  const cards = [...(calm ? [calmCard(calm, now)] : []), ...series.map(ring)].join('');
  if (!cards) {
    return `<section class="panel metal reveal" style="--d:1"><p class="empty">Sesja zakończona przed pierwszą próbą.</p></section>`;
  }
  return `<div class="rings">${cards}</div>
    ${series.length ? `<section class="panel metal reveal" style="--d:2">
      <h2 class="label">Pomyłki w tej sesji</h2>
      ${confusionChips(series, 12)}
    </section>` : ''}`;
};

// Widoki historii i podsumowania: kafle statystyk, oś czasu serii, wskaźniki kołowe,
// pomyłki pokazane prawdziwymi próbkami kolorów, kształtami i literami.
import { EXERCISES } from '../domain/exercises';
import { chanceRate, confusions, hitRate, summarizeByExercise } from '../domain/report';
import { hits, type SeriesResult } from '../domain/session';
import { shapeSvg } from './display';

export const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const pct = (x: number): number => Math.round(x * 100);
const stimuli = new Map(EXERCISES.flatMap((e) => e.stimuli.map((s) => [s.id, s] as const)));
const exerciseName = (id: string): string => EXERCISES.find((e) => e.id === id)?.name ?? id;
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
export const renderHistory = (all: SeriesResult[]): string => {
  if (all.length === 0) {
    return `<div class="empty-state">
      <div class="empty-orbit" aria-hidden="true"><span></span><span></span><span></span></div>
      <p>Tu pojawią się Twoje serie: wynik każdego ćwiczenia na tle poziomu zgadywania.</p>
      <p class="empty">Zacznij od <b>Nauki</b>, potem zrób pierwszy <b>Test</b>.</p>
    </div>`;
  }

  const tiles = summarizeByExercise(all)
    .map((x, i) => {
      const value = x.hitRate === null ? '—' : `${pct(x.hitRate)}<small>%</small>`;
      const above = x.hitRate !== null && x.hitRate > x.chance;
      return `<div class="stat metal" data-ex="${x.exerciseId}" style="--d:${i}">
        <div class="stat-name">${esc(x.name)}</div>
        <div class="stat-value${above ? ' is-above' : ''}">${value}</div>
        <div class="meter"><span class="meter-fill" style="--v:${x.hitRate ?? 0}"></span>
          <span class="meter-chance" style="--c:${x.chance}" title="Poziom zgadywania ${pct(x.chance)}%"></span></div>
        <div class="stat-foot">${x.series ? `${x.series} ${x.series === 1 ? 'seria' : 'serii'} · ${x.trials} prób` : 'jeszcze bez serii'}
          · zgadywanie ${pct(x.chance)}%</div>
      </div>`;
    })
    .join('');

  const recent = all.slice(-40);
  const bars = recent
    .map((s, i) => {
      const rate = hitRate(s);
      const partial = s.trials.length < s.planned ? ' (przerwana)' : '';
      const tip = `${when(s.startedAt)} · ${exerciseName(s.exerciseId)}${partial} · ${hits(s)}/${s.trials.length} (${pct(rate)}%)`;
      return `<div class="bar" data-ex="${s.exerciseId}" style="--v:${rate};--c:${chanceRate(s.exerciseId)};--i:${i}" title="${esc(tip)}">
        <span class="bar-fill"></span><span class="bar-chance"></span></div>`;
    })
    .join('');

  return `<div class="stats">${tiles}</div>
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
  const chance = chanceRate(s.exerciseId);
  const partial = s.trials.length < s.planned;
  return `<div class="ring-card metal" data-ex="${s.exerciseId}" style="--d:${i}">
    <svg class="ring" viewBox="0 0 120 120" aria-hidden="true">
      <circle class="ring-track" cx="60" cy="60" r="${RING_R}" />
      <circle class="ring-arc" cx="60" cy="60" r="${RING_R}" transform="rotate(-90 60 60)"
        style="--C:${RING_C};stroke-dasharray:${RING_C};stroke-dashoffset:${RING_C * (1 - rate)}" />
      <line class="ring-chance" x1="60" y1="1" x2="60" y2="15" transform="rotate(${chance * 360} 60 60)" />
    </svg>
    <div class="ring-center"><b>${hits(s)}</b><span>/ ${s.trials.length}</span></div>
    <div class="ring-name">${esc(exerciseName(s.exerciseId))}${partial ? ' <em>przerwana</em>' : ''}</div>
    <div class="ring-foot">${pct(rate)}% · zgadywanie ${pct(chance)}%</div>
  </div>`;
};

/** Podsumowanie Sesji: wskaźnik kołowy dla każdej Serii i Pomyłki tej Sesji. */
export const renderSummary = (series: SeriesResult[]): string => {
  if (series.length === 0) {
    return `<section class="panel metal reveal" style="--d:1"><p class="empty">Sesja zakończona przed pierwszą próbą.</p></section>`;
  }
  return `<div class="rings">${series.map(ring).join('')}</div>
    <section class="panel metal reveal" style="--d:2">
      <h2 class="label">Pomyłki w tej sesji</h2>
      ${confusionChips(series, 12)}
    </section>`;
};

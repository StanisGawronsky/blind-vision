// Postęp: Opanowanie Ćwiczenia, liczone wprost z historii Serii. W każdej Serii w grze są
// wszystkie Bodźce Ćwiczenia; Ćwiczenie jest Opanowane, gdy w ostatnich Próbach Ćwiczący
// trafia wyraźnie częściej, niż dałoby zgadywanie.
import { EXERCISES, type Exercise, type ExerciseId } from './exercises';
import type { SeriesResult } from './session';

/** Ile ostatnich Prób decyduje o Opanowaniu. */
export const WINDOW = 10;

/**
 * Ile Bodźców było w grze w danej Serii. Najstarsze Serie nie mają tego zapisu — miały
 * wszystkie; Serie z czasów Poziomów mogły mieć mniej.
 */
export const choicesOf = (s: SeriesResult): number =>
  s.choices ?? EXERCISES.find((e) => e.id === s.exerciseId)?.stimuli.length ?? 1;

/**
 * Ile Trafień na WINDOW Prób wystarcza przy `choices` Bodźcach: 60% drogi od Poziomu
 * zgadywania do kompletu. 2–3 Bodźce: 8 na 10, 4 i więcej: 7 na 10.
 */
export const passHits = (choices: number): number => {
  const chance = 1 / choices;
  return Math.ceil(WINDOW * (chance + (1 - chance) * 0.6) - 1e-9);
};

export interface Progress {
  /** Ćwiczenie Opanowane — zalicza jego Etap w Protokole. */
  mastered: boolean;
}

/**
 * Postęp w Ćwiczeniu po podanych Seriach (w kolejności rozegrania). Liczą się tylko Serie na
 * pełnym zestawie Bodźców; po każdej sprawdzamy ostatnie WINDOW Prób. Opanowanie zostaje.
 */
export const progressOf = (exercise: Exercise, series: SeriesResult[]): Progress => {
  const all = exercise.stimuli.length;
  let window: boolean[] = [];
  for (const s of series) {
    if (s.exerciseId !== exercise.id || choicesOf(s) !== all) continue;
    window = [...window, ...s.trials.map((t) => t.hit)].slice(-WINDOW);
    if (window.length === WINDOW && window.filter(Boolean).length >= passHits(all)) return { mastered: true };
  }
  return { mastered: false };
};

/** Od którego Ćwiczenia zaczyna się Sesja: pierwsze nieopanowane (gdy wszystkie — od pierwszego). */
export const startExercise = (series: SeriesResult[]): ExerciseId =>
  (EXERCISES.find((e) => !progressOf(e, series).mastered) ?? EXERCISES[0]).id;

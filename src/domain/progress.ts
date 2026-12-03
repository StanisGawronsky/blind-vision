// Postęp: Poziomy w Ćwiczeniu i Opanowanie, liczone wprost z historii Serii.
// Ćwiczenie zaczyna się od dwóch Bodźców; kolejne dochodzą, gdy w ostatnich Próbach na danym
// Poziomie Ćwiczący trafia wyraźnie częściej, niż dałoby zgadywanie.
import { EXERCISES, type Exercise, type ExerciseId } from './exercises';
import type { SeriesResult } from './session';

/** Ile ostatnich Prób na Poziomie decyduje o przejściu dalej. */
export const WINDOW = 10;

/** Ile jest Bodźców w grze w danej Serii (stare Serie, sprzed Poziomów, miały wszystkie). */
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
  /** Numer Poziomu od 0. */
  level: number;
  /** Ile Bodźców jest w grze na tym Poziomie. */
  choices: number;
  /** Ostatni Poziom zaliczony — Ćwiczenie Opanowane. */
  mastered: boolean;
}

/**
 * Poziom Ćwiczenia po podanych Seriach (w kolejności rozegrania). Liczą się tylko Serie
 * rozegrane na bieżącym Poziomie; po każdej sprawdzamy ostatnie WINDOW Prób tego Poziomu.
 */
export const progressOf = (exercise: Exercise, series: SeriesResult[]): Progress => {
  let level = 0;
  let mastered = false;
  let window: boolean[] = [];
  for (const s of series) {
    if (s.exerciseId !== exercise.id || s.choices !== exercise.levels[level] || mastered) continue;
    window = [...window, ...s.trials.map((t) => t.hit)].slice(-WINDOW);
    if (window.length < WINDOW || window.filter(Boolean).length < passHits(exercise.levels[level])) continue;
    if (level < exercise.levels.length - 1) {
      level++;
      window = [];
    } else {
      mastered = true;
    }
  }
  return { level, choices: exercise.levels[level], mastered };
};

/** Od którego Ćwiczenia zaczyna się Sesja: pierwsze nieopanowane (gdy wszystkie — od pierwszego). */
export const startExercise = (series: SeriesResult[]): ExerciseId =>
  (EXERCISES.find((e) => !progressOf(e, series).mastered) ?? EXERCISES[0]).id;

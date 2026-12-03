import { EXERCISES, type ExerciseId } from './exercises';
import { choicesOf } from './progress';
import { hits, type SeriesResult } from './session';

export interface Confusion {
  exercise: string;
  shownId: string;
  answeredId: string;
  shown: string;
  answered: string;
  count: number;
}

const label = (id: string): string =>
  EXERCISES.flatMap((e) => e.stimuli).find((s) => s.id === id)?.label ?? id;

/** Pomyłki z wielu Serii, od najczęstszych. */
export const confusions = (series: SeriesResult[]): Confusion[] => {
  const map = new Map<string, Confusion>();
  for (const s of series) {
    const exercise = EXERCISES.find((e) => e.id === s.exerciseId)?.name ?? s.exerciseId;
    for (const t of s.trials) {
      if (t.hit) continue;
      const key = `${s.exerciseId}|${t.stimulusId}|${t.answerId}`;
      const c = map.get(key) ?? {
        exercise,
        shownId: t.stimulusId,
        answeredId: t.answerId,
        shown: label(t.stimulusId),
        answered: label(t.answerId),
        count: 0,
      };
      c.count++;
      map.set(key, c);
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
};

/** Poziom zgadywania Serii: odsetek Trafień, jaki dałoby samo zgadywanie (1 / Bodźce w grze). */
export const chanceRate = (s: SeriesResult): number => 1 / choicesOf(s);

export const hitRate = (s: SeriesResult): number => (s.trials.length ? hits(s) / s.trials.length : 0);

export interface ExerciseSummary {
  exerciseId: ExerciseId;
  name: string;
  series: number;
  trials: number;
  /** Trafienia / Próby ze wszystkich Serii tego Ćwiczenia; null, gdy nie było Prób. */
  hitRate: number | null;
  /** Poziom zgadywania tych Prób (Serie na różnych Poziomach — średnia ważona Próbami). */
  chance: number | null;
}

/** Podsumowanie każdego Ćwiczenia (w stałej kolejności), także tych bez Serii. */
export const summarizeByExercise = (series: SeriesResult[]): ExerciseSummary[] =>
  EXERCISES.map((ex) => {
    const own = series.filter((s) => s.exerciseId === ex.id);
    const trials = own.reduce((n, s) => n + s.trials.length, 0);
    const hit = own.reduce((n, s) => n + hits(s), 0);
    const chance = own.reduce((n, s) => n + chanceRate(s) * s.trials.length, 0);
    return {
      exerciseId: ex.id,
      name: ex.name,
      series: own.length,
      trials,
      hitRate: trials ? hit / trials : null,
      chance: trials ? chance / trials : null,
    };
  });

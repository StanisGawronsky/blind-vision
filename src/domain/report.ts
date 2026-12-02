import { EXERCISES } from './exercises';
import type { SeriesResult } from './session';

export interface Confusion {
  exercise: string;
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
      const c = map.get(key) ?? { exercise, shown: label(t.stimulusId), answered: label(t.answerId), count: 0 };
      c.count++;
      map.set(key, c);
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
};

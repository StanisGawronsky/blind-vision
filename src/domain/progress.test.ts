import { describe, expect, it } from 'vitest';
import { exerciseById } from './exercises';
import { parseTrialUtterance } from './parse';
import { passHits, progressOf, startExercise } from './progress';
import type { ExerciseId } from './exercises';
import type { SeriesResult } from './session';

/** Seria z podanymi wynikami Prób (true = Trafienie). */
const series = (exerciseId: ExerciseId, choices: number | undefined, hits: boolean[]): SeriesResult => ({
  exerciseId,
  startedAt: '',
  planned: hits.length,
  choices,
  trials: hits.map((hit) => ({ stimulusId: 'x', answerId: hit ? 'x' : 'y', hit })),
});
const times = (n: number, hit: boolean) => Array<boolean>(n).fill(hit);
const kolory = exerciseById('kolory');

describe('passHits', () => {
  it('2–3 Bodźce: 8 na 10, 4 i więcej: 7 na 10', () => {
    expect([2, 3, 4, 6, 10].map(passHits)).toEqual([8, 8, 7, 7, 7]);
  });
});

describe('progressOf', () => {
  it('bez historii: Poziom pierwszy, dwa Bodźce', () => {
    expect(progressOf(kolory, [])).toEqual({ level: 0, choices: 2, mastered: false });
  });

  it('liczy ostatnie 10 Prób na Poziomie, także z kilku krótkich Serii', () => {
    const five = series('kolory', 2, times(5, true));
    expect(progressOf(kolory, [five]).level).toBe(0);
    expect(progressOf(kolory, [five, five]).level).toBe(1);
  });

  it('dawne Pudła wypadają z okna: 3 Pudła, potem 8 Trafień z rzędu wystarczy', () => {
    const s = series('kolory', 2, [...times(3, false), ...times(7, true)]);
    expect(progressOf(kolory, [s]).level).toBe(0);
    expect(progressOf(kolory, [s, series('kolory', 2, [true])]).level).toBe(1);
  });

  it('nie liczy Serii z innego Poziomu, innego Ćwiczenia ani sprzed Poziomów', () => {
    const others = [
      series('kolory', 3, times(10, true)),
      series('ksztalty', 2, times(10, true)),
      series('kolory', undefined, times(10, true)),
    ];
    expect(progressOf(kolory, others).level).toBe(0);
  });

  it('po awansie okno zaczyna się od nowa', () => {
    const history = [series('kolory', 2, times(10, true)), series('kolory', 3, times(7, true))];
    expect(progressOf(kolory, history)).toEqual({ level: 1, choices: 3, mastered: false });
  });

  it('zaliczony ostatni Poziom to Opanowanie (Poziom zostaje ostatni)', () => {
    const history = [2, 3, 4, 6].map((c) => series('kolory', c, times(10, true)));
    expect(progressOf(kolory, history)).toEqual({ level: 3, choices: 6, mastered: true });
  });
});

describe('startExercise', () => {
  it('pierwsze nieopanowane Ćwiczenie; gdy wszystkie Opanowane — od początku', () => {
    expect(startExercise([])).toBe('swiatlo');
    const light = series('swiatlo', 2, times(10, true));
    expect(startExercise([light])).toBe('kolory');
    const all = [
      light,
      ...[2, 3, 4, 6].map((c) => series('kolory', c, times(10, true))),
      ...[2, 3, 4, 6].map((c) => series('ksztalty', c, times(10, true))),
      ...[2, 4, 6, 10].map((c) => series('napisy', c, times(10, true))),
    ];
    expect(startExercise(all)).toBe('swiatlo');
  });
});

describe('Odpowiedzi w Świetle', () => {
  const swiatlo = exerciseById('swiatlo');
  it.each([
    ['jasno', 'jasno'], ['jasne', 'jasno'], ['biały', 'jasno'], ['światło', 'jasno'], ['light', 'jasno'],
    ['ciemno', 'ciemno'], ['ciemność', 'ciemno'], ['czarny', 'ciemno'], ['dark', 'ciemno'], ['black', 'ciemno'],
    ['chyba ciemno', 'ciemno'],
  ])('„%s” → %s', (said, id) => {
    expect(parseTrialUtterance([said], swiatlo)).toEqual({ kind: 'answer', stimulusId: id });
  });
});

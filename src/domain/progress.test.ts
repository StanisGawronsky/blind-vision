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
  it('bez historii: nieopanowane', () => {
    expect(progressOf(kolory, [])).toEqual({ mastered: false });
  });

  it('wszystkie 6 kolorów: 7 Trafień w ostatnich 10 Próbach, także z kilku krótkich Serii', () => {
    const four = series('kolory', 6, times(4, true));
    expect(progressOf(kolory, [four]).mastered).toBe(false);
    expect(progressOf(kolory, [four, series('kolory', 6, [false, false, false, true, true, true])]).mastered).toBe(true);
    expect(progressOf(kolory, [four, series('kolory', 6, [false, false, false, false, true, true])]).mastered).toBe(false);
  });

  it('dawne Pudła wypadają z okna: 4 Pudła, potem 7 Trafień z rzędu wystarczy', () => {
    const s = series('kolory', 6, [...times(4, false), ...times(6, true)]);
    expect(progressOf(kolory, [s]).mastered).toBe(false);
    expect(progressOf(kolory, [s, series('kolory', 6, [true])]).mastered).toBe(true);
  });

  it('liczy najstarsze Serie (bez zapisu — miały wszystkie), nie liczy tych z mniejszą liczbą Bodźców', () => {
    expect(progressOf(kolory, [series('kolory', undefined, times(10, true))]).mastered).toBe(true);
    const others = [series('kolory', 2, times(10, true)), series('kolory', 4, times(10, true)), series('ksztalty', 6, times(10, true))];
    expect(progressOf(kolory, others).mastered).toBe(false);
  });

  it('Opanowanie zostaje, choćby później szło gorzej', () => {
    const history = [series('kolory', 6, times(10, true)), series('kolory', 6, times(10, false))];
    expect(progressOf(kolory, history).mastered).toBe(true);
  });

  it('Światło (dwa Bodźce): 8 na 10', () => {
    const swiatlo = exerciseById('swiatlo');
    expect(progressOf(swiatlo, [series('swiatlo', 2, [...times(3, false), ...times(7, true)])]).mastered).toBe(false);
    expect(progressOf(swiatlo, [series('swiatlo', 2, [...times(2, false), ...times(8, true)])]).mastered).toBe(true);
  });
});

describe('startExercise', () => {
  it('pierwsze nieopanowane Ćwiczenie; gdy wszystkie Opanowane — od początku', () => {
    expect(startExercise([])).toBe('swiatlo');
    const light = series('swiatlo', 2, times(10, true));
    expect(startExercise([light])).toBe('kolory');
    const all = [
      light,
      series('kolory', 6, times(10, true)),
      series('ksztalty', 6, times(10, true)),
      series('napisy', 10, times(10, true)),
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

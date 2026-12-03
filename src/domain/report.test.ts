import { expect, it } from 'vitest';
import { chanceRate, confusions, summarizeByExercise } from './report';
import type { SeriesResult } from './session';

const t = (stimulusId: string, answerId: string) => ({ stimulusId, answerId, hit: stimulusId === answerId });
const kolory = (...trials: ReturnType<typeof t>[]): SeriesResult => ({
  exerciseId: 'kolory',
  startedAt: '',
  planned: trials.length,
  trials,
});

it('zlicza Pomyłki z wielu Serii, od najczęstszych', () => {
  const result = confusions([
    kolory(t('czerwony', 'pomaranczowy'), t('zolty', 'zolty'), t('zielony', 'niebieski')),
    kolory(t('czerwony', 'pomaranczowy')),
  ]);
  expect(result).toEqual([
    { exercise: 'Kolory', shownId: 'czerwony', answeredId: 'pomaranczowy', shown: 'czerwony', answered: 'pomarańczowy', count: 2 },
    { exercise: 'Kolory', shownId: 'zielony', answeredId: 'niebieski', shown: 'zielony', answered: 'niebieski', count: 1 },
  ]);
});

it('Poziom zgadywania to 1 / Bodźce w grze; stare Serie, sprzed Poziomów, miały wszystkie', () => {
  expect(chanceRate({ ...kolory(t('czerwony', 'czerwony')), choices: 2 })).toBeCloseTo(1 / 2);
  expect(chanceRate({ ...kolory(t('czerwony', 'czerwony')), choices: 4 })).toBeCloseTo(1 / 4);
  expect(chanceRate(kolory(t('czerwony', 'czerwony')))).toBeCloseTo(1 / 6);
  expect(chanceRate({ exerciseId: 'napisy', startedAt: '', planned: 1, trials: [] })).toBeCloseTo(1 / 10);
});

it('podsumowuje każde Ćwiczenie, ważąc liczbą Prób (także Poziom zgadywania)', () => {
  const [l, k, s] = summarizeByExercise([
    kolory(t('czerwony', 'czerwony'), t('zolty', 'zielony'), t('zielony', 'zielony'), t('niebieski', 'zolty')),
    { ...kolory(t('czerwony', 'czerwony'), t('niebieski', 'niebieski')), choices: 2 },
  ]);
  expect(l).toMatchObject({ exerciseId: 'swiatlo', series: 0, trials: 0, hitRate: null, chance: null });
  expect(k).toMatchObject({ exerciseId: 'kolory', series: 2, trials: 6, hitRate: 4 / 6 });
  expect(k.chance).toBeCloseTo((4 * (1 / 6) + 2 * (1 / 2)) / 6);
  expect(s).toMatchObject({ exerciseId: 'ksztalty', series: 0, trials: 0, hitRate: null });
});

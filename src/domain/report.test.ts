import { expect, it } from 'vitest';
import { confusions } from './report';

it('zlicza Pomyłki z wielu Serii, od najczęstszych', () => {
  const t = (stimulusId: string, answerId: string) => ({ stimulusId, answerId, hit: stimulusId === answerId });
  const result = confusions([
    { exerciseId: 'kolory', startedAt: '', planned: 3, trials: [t('czerwony', 'pomaranczowy'), t('zolty', 'zolty'), t('zielony', 'niebieski')] },
    { exerciseId: 'kolory', startedAt: '', planned: 1, trials: [t('czerwony', 'pomaranczowy')] },
  ]);
  expect(result).toEqual([
    { exercise: 'Kolory', shown: 'czerwony', answered: 'pomarańczowy', count: 2 },
    { exercise: 'Kolory', shown: 'zielony', answered: 'niebieski', count: 1 },
  ]);
});

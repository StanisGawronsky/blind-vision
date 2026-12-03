import { describe, expect, it } from 'vitest';
import { EXERCISES } from './exercises';
import {
  EndSession,
  LEVEL_UP,
  MASTERED,
  pickStimulus,
  runSession,
  SPOKEN_INTRO,
  type Gesture,
  type SessionIO,
  type SeriesResult,
} from './session';

/** Atrapa IO: odtwarza z góry zapisane wypowiedzi; odpowiedzi mogą zależeć od pokazanego Bodźca. */
/** Linia skryptu: wypowiedź, wypowiedź zależna od Bodźca albo Gest. */
type Line = string | ((shownId: string | null) => string) | { gesture: Gesture };

const scriptedIO = (script: Line[]) => {
  const said: string[] = [];
  const cues: string[] = [];
  const shown: (string | null)[] = [];
  let last: string | null = null;
  const io: SessionIO = {
    show: (s) => {
      last = s?.id ?? null;
      shown.push(last);
    },
    say: async (t) => void said.push(t),
    cue: async (c) => void cues.push(c),
    pause: async () => {},
    listen: async () => {
      const next = script.shift();
      if (next === undefined) throw new Error(`Skrypt się skończył. Ostatnie: ${said.slice(-3).join(' | ')}`);
      if (typeof next === 'object') return next.gesture;
      return [typeof next === 'function' ? next(last) : next];
    },
  };
  return { io, said, cues, shown };
};

const correct = (id: string | null) => {
  const s = EXERCISES.flatMap((e) => e.stimuli).find((x) => x.id === id)!;
  return s.words[0] ?? s.id;
};
const wrongColor = (id: string | null) => (id === 'czerwony' ? 'blue' : 'red');

/** Historia, w której Światło jest już Opanowane — Sesja zaczyna od Kolorów. */
const lightMastered: SeriesResult[] = [
  {
    exerciseId: 'swiatlo',
    startedAt: '',
    planned: 10,
    choices: 2,
    trials: Array.from({ length: 10 }, () => ({ stimulusId: 'jasno', answerId: 'jasno', hit: true })),
  },
];
const fromColors = { history: lightMastered };

/** Powtarzalne losowanie (LCG) do testów rozkładu. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 2 ** 32;
  return seed / 2 ** 32;
};
/** Losowanie z góry ustalonymi liczbami, w kółko. */
const cycle = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('pickStimulus', () => {
  it('każdy Bodziec z tą samą szansą, także dwa razy z rzędu — kolejności nie da się przewidzieć', () => {
    const pool = EXERCISES[0].stimuli;
    const random = seeded(42);
    const ids = Array.from({ length: 4000 }, () => pickStimulus(pool, random).id);
    for (const s of pool) expect(ids.filter((x) => x === s.id).length / ids.length).toBeCloseTo(0.5, 1);
    const repeats = ids.slice(1).filter((x, i) => x === ids[i]).length / (ids.length - 1);
    expect(repeats).toBeCloseTo(0.5, 1); // przy zakazie powtórek byłoby 0: czyste naprzemienne
  });

  it('skrajne liczby losowania nie wychodzą poza pulę', () => {
    const pool = EXERCISES[1].stimuli;
    expect(pickStimulus(pool, () => 0).id).toBe(pool[0].id);
    expect(pickStimulus(pool, () => 0.999999).id).toBe(pool.at(-1)!.id);
  });
});

describe('runSession', () => {
  it('pełna Sesja od zera: cztery Serie od Światła, po każdej „tak”, na koniec podsumowanie', async () => {
    const n = 3;
    const script = [
      ...Array(n).fill(correct), 'tak',
      ...Array(n).fill(correct), 'tak',
      ...Array(n).fill(correct), 'tak',
      ...Array(n).fill(correct),
    ];
    const { io, said } = scriptedIO(script);
    const saved: SeriesResult[] = [];
    const result = await runSession(io, { seriesLength: n, onSeriesComplete: (s) => saved.push(s) });

    expect(result.map((s) => s.exerciseId)).toEqual(['swiatlo', 'kolory', 'ksztalty', 'napisy']);
    expect(result.every((s) => s.trials.every((t) => t.hit))).toBe(true);
    expect(saved).toEqual(result);
    expect(said[0]).toBe('Ćwiczenie: światło. Do wyboru: jasno albo ciemno. 3 próby.');
    expect(said).toContain('Przejść do kolorów?');
    expect(said).toContain('Przejść do kształtów?');
    expect(said).toContain('Przejść do napisów?');
    expect(said.at(-1)).toBe(
      'Koniec sesji. Podsumowanie. Światło: 3 na 3. Kolory: 3 na 3. Kształty: 3 na 3. Napisy: 3 na 3.',
    );
  });

  it('po Pudle mówi prawidłowy kolor i liczy Pomyłkę', async () => {
    const { io, said, cues } = scriptedIO([wrongColor, correct, 'koniec']);
    const result = await runSession(io, { seriesLength: 10, ...fromColors });

    expect(result).toHaveLength(1);
    const [miss, hit] = result[0].trials;
    expect(miss.hit).toBe(false);
    expect(miss.answerId).not.toBe(miss.stimulusId);
    expect(hit.hit).toBe(true);
    expect(cues.filter((c) => c !== 'ready')).toEqual(['miss', 'hit']);
    expect(said.some((t) => /^Nie\. To był /.test(t))).toBe(true);
    expect(said.at(-1)).toBe('Koniec sesji. Podsumowanie. Kolory: 1 na 2.');
  });

  it('„nie” po Serii powtarza to samo Ćwiczenie', async () => {
    const { io, said } = scriptedIO([correct, 'nie', correct, 'koniec']);
    const result = await runSession(io, { seriesLength: 1, ...fromColors });

    expect(result.map((s) => s.exerciseId)).toEqual(['kolory', 'kolory']);
    expect(said).toContain('Powtarzamy kolory.');
  });

  it('Niezrozumienie i „powtórz” nie zamykają Próby', async () => {
    const { io, said, cues } = scriptedIO(['różowy', 'powtórz', correct, 'koniec']);
    const result = await runSession(io, { seriesLength: 1, ...fromColors });

    expect(result[0].trials).toHaveLength(1);
    expect(result[0].trials[0].hit).toBe(true);
    expect(cues).toContain('unknown');
    expect(said).toContain('Nie zrozumiałem, powtórz.');
    expect(said.filter((t) => t === 'Kolor gotowy.')).toHaveLength(2);
  });

  it('pytanie tak/nie ponawia się, aż padnie jasna odpowiedź', async () => {
    const { io, said } = scriptedIO([correct, 'czerwony', 'no tak', 'tak', 'koniec']);
    const result = await runSession(io, { seriesLength: 1, ...fromColors });

    expect(result.map((s) => s.exerciseId)).toEqual(['kolory']);
    expect(said.filter((t) => t === 'Powiedz tak albo nie.')).toHaveLength(2);
    expect(said).toContain('Ćwiczenie: kształty. Poziom pierwszy. Do wyboru: koło albo krzyż. 1 próba.');
  });

  it('„koniec” w pierwszej Próbie: nic nie zapisuje', async () => {
    const saved: SeriesResult[] = [];
    const { io, said } = scriptedIO(['koniec']);
    const result = await runSession(io, { seriesLength: 10, onSeriesComplete: (s) => saved.push(s) });

    expect(result).toEqual([]);
    expect(saved).toEqual([]);
    expect(said.at(-1)).toBe('Koniec sesji.');
  });

  it('Bodziec jest widoczny podczas słuchania, a między Próbami ekran jest pusty', async () => {
    const { io, shown } = scriptedIO([correct, correct, 'koniec']);
    await runSession(io, { seriesLength: 5, ...fromColors });
    expect(shown.slice(0, 4).map((x) => x === null)).toEqual([true, false, true, false]);
  });
});

describe('Gesty w Teście', () => {
  const tap = { gesture: 'tap' as const };
  const double = { gesture: 'double' as const };
  const hold = { gesture: 'hold' as const };

  it('w Próbie: stuknięcie nic nie robi, podwójne powtarza „gotowe”, przytrzymanie kończy', async () => {
    const { io, said, cues } = scriptedIO([tap, double, correct, hold]);
    const result = await runSession(io, { seriesLength: 2, ...fromColors });

    expect(said.filter((t) => t === 'Kolor gotowy.')).toHaveLength(3); // 2 w pierwszej Próbie, 1 w drugiej
    expect(said).not.toContain('Nie zrozumiałem, powtórz.');
    expect(cues).not.toContain('unknown');
    expect(result[0].trials).toEqual([expect.objectContaining({ hit: true })]);
    expect(said.at(-1)).toContain('Koniec sesji.');
  });

  it('po Serii: stuknięcie = tak, podwójne i „powtórz” = ta sama Seria jeszcze raz', async () => {
    const { io, said } = scriptedIO([correct, double, correct, 'powtórz', correct, tap, correct, 'koniec']);
    const result = await runSession(io, { seriesLength: 1, ...fromColors });

    expect(result.map((s) => s.exerciseId)).toEqual(['kolory', 'kolory', 'kolory', 'ksztalty']);
    expect(said.filter((t) => t === 'Powtarzamy kolory.')).toHaveLength(2);
  });
});

describe('przerwanie z zewnątrz (przytrzymanie, Esc)', () => {
  it('IO rzuca EndSession w trakcie mówienia — Sesja zapisuje Próby i mówi podsumowanie', async () => {
    const { io, said } = scriptedIO([correct, correct]);
    let readies = 0;
    const say = io.say;
    io.say = async (t) => {
      if (t === 'Kolor gotowy.' && ++readies === 2) throw new EndSession();
      return say(t);
    };
    const result = await runSession(io, { seriesLength: 5, ...fromColors });

    expect(result).toHaveLength(1);
    expect(result[0].trials).toHaveLength(1);
    expect(said.at(-1)).toBe('Koniec sesji. Podsumowanie. Kolory: 1 na 1.');
  });
});

describe('nagrania głosu', () => {
  it('każdy odcinek, który Sesja mówi, ma nagranie w allPhrases()', async () => {
    const { allPhrases, splitSegments } = await import('./phrases');
    const known = new Set(allPhrases());
    const scenarios: Array<[number, Array<string | ((id: string | null) => string)>, SeriesResult[]]> = [
      [3, [...Array(3).fill(wrongColor), 'tak', ...Array(3).fill(correct), 'nie', ...Array(3).fill(correct), 'tak', ...Array(3).fill(correct)], lightMastered],
      [20, [correct, 'różowy', 'powtórz', 'zielony', correct, 'koniec'], lightMastered],
      [1, [correct, 'czerwony', 'tak', 'koniec'], lightMastered],
      [10, ['koniec'], []],
      [10, [...Array(10).fill(correct), 'tak', ...Array(10).fill(correct), 'nie', correct, 'koniec'], []],
    ];
    for (const [n, script, history] of scenarios) {
      const { io, said } = scriptedIO(script);
      await runSession(io, { seriesLength: n, history, intro: true });
      for (const segment of said.flatMap(splitSegments)) expect(known, segment).toContain(segment);
    }
  });
});

describe('Poziomy', () => {
  it('od Kolorów: Poziom pierwszy, w grze tylko czerwony i niebieski', async () => {
    const { io, said, shown } = scriptedIO([...Array(6).fill(correct), 'koniec']);
    const result = await runSession(io, { seriesLength: 6, ...fromColors, random: cycle([0.1, 0.9]) });

    expect(said[0]).toBe('Ćwiczenie: kolory. Poziom pierwszy. Do wyboru: czerwony albo niebieski. 6 prób.');
    expect(new Set(shown.filter(Boolean))).toEqual(new Set(['czerwony', 'niebieski']));
    expect(result[0].choices).toBe(2);
  });

  it('Odpowiedź spoza Poziomu nie jest Pudłem: przypomina, z czego wybierać, i słucha dalej', async () => {
    const { io, said, cues } = scriptedIO(['zielony', correct, 'koniec']);
    const result = await runSession(io, { seriesLength: 2, ...fromColors });

    expect(result[0].trials).toEqual([expect.objectContaining({ hit: true })]);
    expect(cues).toContain('unknown');
    expect(said).toContain('Do wyboru: czerwony albo niebieski.');
  });

  it('dość Trafień w ostatnich 10 Próbach: „Następny poziom”, kolejna Seria ma o Bodziec więcej', async () => {
    const { io, said } = scriptedIO([...Array(10).fill(correct), 'nie', correct, 'koniec']);
    const result = await runSession(io, { seriesLength: 10, ...fromColors });

    expect(said).toContain(LEVEL_UP);
    expect(said).toContain('Ćwiczenie: kolory. Poziom drugi. Do wyboru: czerwony, niebieski albo żółty. 10 prób.');
    expect(result.map((s) => s.choices)).toEqual([2, 3]);
  });

  it('za mało Trafień: zostaje ten sam Poziom', async () => {
    const script = [...Array(3).fill(wrongColor), ...Array(7).fill(correct), 'nie', 'koniec'];
    const { io, said } = scriptedIO(script);
    await runSession(io, { seriesLength: 10, ...fromColors });

    expect(said).not.toContain(LEVEL_UP);
    expect(said.filter((t) => t.includes('Poziom pierwszy.'))).toHaveLength(2);
  });

  it('zaliczony ostatni Poziom: „Ćwiczenie opanowane”, następna Sesja zaczyna od kolejnego Ćwiczenia', async () => {
    const first = scriptedIO([...Array(10).fill(correct), 'koniec']);
    const done = await runSession(first.io, { seriesLength: 10 });
    expect(first.said).toContain(MASTERED);

    const second = scriptedIO(['koniec']);
    await runSession(second.io, { seriesLength: 10, history: done });
    expect(second.said[0]).toMatch(/^Ćwiczenie: kolory\. Poziom pierwszy\./);
  });

  it('wprowadzenie głosem tylko na życzenie, przed pierwszym Ćwiczeniem', async () => {
    const withIntro = scriptedIO(['koniec']);
    await runSession(withIntro.io, { seriesLength: 10, intro: true });
    expect(withIntro.said[0]).toBe(SPOKEN_INTRO);

    const without = scriptedIO(['koniec']);
    await runSession(without.io, { seriesLength: 10 });
    expect(without.said).not.toContain(SPOKEN_INTRO);
  });
});

import { describe, expect, it } from 'vitest';
import { EXERCISES, exerciseById } from './exercises';
import { parseLearningUtterance } from './parse';
import { allPhrases, splitSegments } from './phrases';
import { runLearning, SPOKEN_INTRO, type Gesture, type SessionIO } from './session';

const scriptedIO = (script: Array<string | { gesture: Gesture }>) => {
  const said: string[] = [];
  const shown: (string | null)[] = [];
  const io: SessionIO = {
    show: (s) => void shown.push(s?.id ?? null),
    say: async (t) => void said.push(t),
    cue: async () => {},
    pause: async () => {},
    listen: async () => {
      const next = script.shift();
      if (next === undefined) throw new Error(`Skrypt się skończył. Ostatnie: ${said.slice(-3).join(' | ')}`);
      return typeof next === 'object' ? next.gesture : [next];
    },
  };
  return { io, said, shown };
};

const kolory = exerciseById('kolory');
const command = (c: string) => ({ kind: 'command', command: c });

describe('parseLearningUtterance', () => {
  it.each([
    ['dalej', 'next'],
    ['następny', 'next'],
    ['next', 'next'],
    ['ok', 'next'],
    ['czerwony', 'next'],
    ['powtórz', 'repeat'],
    ['koniec', 'end'],
  ])('„%s” → %s', (said, c) => {
    expect(parseLearningUtterance([said], kolory)).toEqual(command(c));
  });

  it('inne słowa to Niezrozumienie', () => {
    expect(parseLearningUtterance(['różowy'], kolory)).toEqual({ kind: 'unknown' });
  });
});

describe('runLearning', () => {
  const dalej = (n: number) => Array<string>(n).fill('dalej');
  const [l, k, s, n] = EXERCISES.map((e) => e.stimuli.length);

  it('pokazuje każdy Bodziec po kolei z nazwą, przez wszystkie Ćwiczenia', async () => {
    const { io, said, shown } = scriptedIO([...dalej(l), 'tak', ...dalej(k), 'tak', ...dalej(s), 'tak', ...dalej(n)]);
    await runLearning(io);

    const stimuli = EXERCISES.flatMap((e) => e.stimuli);
    expect(shown.filter((x) => x !== null)).toEqual(stimuli.map((x) => x.id));
    stimuli.forEach((x) => expect(said).toContain(x.present));
    expect(said).toContain('Teraz jest jasno.');
    expect(said).toContain('To jest czerwony.');
    expect(said).toContain('To jest gwiazda.');
    expect(said).toContain('To jest litera A.');
    expect(said.at(-1)).toBe('Koniec nauki.');
  });

  it('„powtórz” mówi nazwę jeszcze raz, Niezrozumienie podpowiada komendy', async () => {
    const { io, said } = scriptedIO(['powtórz', 'hmm', 'dalej', 'koniec']);
    await runLearning(io);

    expect(said.filter((t) => t === 'Teraz jest jasno.')).toHaveLength(2);
    expect(said).toContain('Powiedz dalej albo powtórz.');
    expect(said.at(-1)).toBe('Koniec nauki.');
  });

  it('gesty: stuknięcie = dalej, podwójne = powtórz nazwę, przytrzymanie = koniec', async () => {
    const { io, said, shown } = scriptedIO([{ gesture: 'double' }, { gesture: 'tap' }, { gesture: 'hold' }]);
    await runLearning(io);

    expect(said.filter((t) => t === 'Teraz jest jasno.')).toHaveLength(2);
    expect(shown.filter((x) => x !== null)).toEqual(['jasno', 'ciemno']);
    expect(said.at(-1)).toBe('Koniec nauki.');
  });

  it('„nie” po Ćwiczeniu powtarza Naukę tego samego Ćwiczenia', async () => {
    const { io, said, shown } = scriptedIO([...dalej(l), 'nie', ...dalej(l), 'koniec']);
    await runLearning(io);

    expect(said).toContain('Powtarzamy światło.');
    expect(shown.filter((x) => x !== null)).toHaveLength(2 * l);
  });

  it('każdy odcinek, który Nauka mówi, ma nagranie', async () => {
    const known = new Set(allPhrases());
    const { io, said } = scriptedIO([
      'powtórz', 'hmm', ...dalej(l), 'nie', ...dalej(l), 'tak',
      ...dalej(k - 1), 'czerwony', 'tak', ...dalej(s), 'tak', ...dalej(n),
    ]);
    await runLearning(io, { intro: true });
    expect(said[0]).toBe(SPOKEN_INTRO);
    for (const segment of said.flatMap(splitSegments)) expect(known, segment).toContain(segment);
  });
});

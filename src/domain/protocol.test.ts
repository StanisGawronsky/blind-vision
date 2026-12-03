import { describe, expect, it } from 'vitest';
import {
  CALM_ATTEMPTS_TO_PASS,
  CALM_FULL,
  CALM_GAP_MS,
  CALM_SHORT,
  calmPassed,
  NOTICE_QUESTION,
  sayCalmly,
  type CalmResult,
} from './calm';
import { EXERCISES } from './exercises';
import { allPhrases, calmPhrases, splitSegments } from './phrases';
import { PROTOCOL_SERIES_LENGTH, protocolPlan, protocolStage, runCalmSession, runProtocol, STAGES } from './protocol';
import { ANOTHER_SERIES, EndSession, MASTERED, runSession, type Gesture, type SessionIO, type SeriesResult } from './session';

type Line = string | ((shownId: string | null) => string) | { gesture: Gesture };

const scriptedIO = (script: Line[]) => {
  const said: string[] = [];
  const pauses: number[] = [];
  let last: string | null = null;
  const io: SessionIO = {
    show: (s) => void (last = s?.id ?? null),
    say: async (t) => void said.push(t),
    cue: async () => {},
    pause: async (ms) => void pauses.push(ms),
    listen: async () => {
      const next = script.shift();
      if (next === undefined) throw new Error(`Skrypt się skończył. Ostatnie: ${said.slice(-3).join(' | ')}`);
      if (typeof next === 'object') return next.gesture;
      return [typeof next === 'function' ? next(last) : next];
    },
  };
  return { io, said, pauses };
};

const correct = (id: string | null) => EXERCISES.flatMap((e) => e.stimuli).find((x) => x.id === id)!.words[0];
const full = (noticed: boolean | null, completed = true): CalmResult => ({ startedAt: '', kind: 'full', completed, noticed });
const series = (exerciseId: SeriesResult['exerciseId'], choices: number, hits: number): SeriesResult => ({
  exerciseId,
  startedAt: '',
  planned: 10,
  choices,
  trials: Array.from({ length: 10 }, (_, i) => ({ stimulusId: 'x', answerId: i < hits ? 'x' : 'y', hit: i < hits })),
});

describe('Wyciszenie', () => {
  it('pełne trwa około 10 minut, krótkie około 2', () => {
    const seconds = (steps: { pauseSec: number }[]) => steps.reduce((n, s) => n + s.pauseSec, 0);
    // Same cisze; mowa lektora dokłada ok. 1,5 minuty.
    expect(seconds(CALM_FULL) / 60).toBeGreaterThan(7.5);
    expect(seconds(CALM_FULL) / 60).toBeLessThan(9);
    expect(seconds(CALM_SHORT) / 60).toBeGreaterThan(1);
    expect(seconds(CALM_SHORT) / 60).toBeLessThan(2);
  });

  it(`zaliczone po „tak” albo po ${CALM_ATTEMPTS_TO_PASS} ukończonych pełnych`, () => {
    expect(calmPassed([])).toBe(false);
    expect(calmPassed([full(true)])).toBe(true);
    expect(calmPassed([full(false), full(false)])).toBe(false);
    expect(calmPassed([full(false), full(false), full(false)])).toBe(true);
    expect(calmPassed([full(false), full(false), full(null, false)])).toBe(false);
    expect(calmPassed([{ startedAt: '', kind: 'short', completed: true, noticed: null }])).toBe(false);
  });
});

describe('protocolStage i protocolPlan', () => {
  it('Wyciszenie, potem pierwsze nieopanowane Ćwiczenie', () => {
    expect(STAGES).toEqual(['wyciszenie', 'swiatlo', 'kolory', 'ksztalty', 'napisy']);
    expect(protocolStage([], [])).toBe('wyciszenie');
    expect(protocolStage([], [full(true)])).toBe('swiatlo');
    expect(protocolStage([series('swiatlo', 2, 10)], [full(true)])).toBe('kolory');
  });

  it('plan na ekran: Etapy z ich stanem, poziom i kroki', () => {
    const plan = protocolPlan([series('swiatlo', 2, 10), series('kolory', 2, 9)], [full(true)]);
    expect(plan.stage).toBe('kolory');
    expect(plan.index).toBe(2);
    expect(plan.level).toBe('poziom 2 z 4');
    expect(plan.stages.map((s) => s.state)).toEqual(['done', 'done', 'current', 'next', 'next']);
    expect(plan.steps.join(' ')).toContain('Do wyboru: czerwony, niebieski, żółty.');
    expect(protocolPlan([], []).steps.join(' ')).toContain('10 minut');
  });
});

describe('runProtocol', () => {
  it('pierwsza Sesja: Etap pierwszy, pełne Wyciszenie, pytanie; „tak” zalicza, „nie” na przejście kończy', async () => {
    const { io, said, pauses } = scriptedIO(['tak', 'nie']);
    const recorded: CalmResult[] = [];
    const result = await runProtocol(io, { onCalmComplete: (c) => recorded.push(c) });

    // Spokojna narracja: zdanie po zdaniu, z oddechem między zdaniami.
    const calmSegments = CALM_FULL.flatMap((s) => splitSegments(s.say));
    expect(said.slice(0, 2)).toEqual(['Etap pierwszy z pięciu:', 'wyciszenie.']);
    expect(said.slice(2, 2 + calmSegments.length)).toEqual(calmSegments);
    expect(pauses.filter((ms) => ms >= 2000)).toEqual(CALM_FULL.map((s) => s.pauseSec * 1000));
    expect(pauses.filter((ms) => ms < 2000).every((ms) => Object.values(CALM_GAP_MS).includes(ms))).toBe(true);
    expect(said).toContain(NOTICE_QUESTION);
    expect(said.join(' ')).toContain('Świetnie. Wyciszenie zaliczone.');
    expect(said).toContain('Przejść do światła?');
    expect(said.at(-1)).toBe('Koniec sesji.');
    expect(recorded).toEqual([expect.objectContaining({ kind: 'full', completed: true, noticed: true })]);
    expect(result).toEqual({ series: [], calm: recorded[0] });
  });

  it('„nie” na pytanie: Etap niezaliczony, Sesja się kończy bez propozycji przejścia', async () => {
    const { io, said } = scriptedIO(['nie']);
    await runProtocol(io);
    expect(said.join(' ')).toContain('To normalne. Wrażenia przychodzą z czasem.');
    expect(said).not.toContain('Przejść do światła?');
    expect(said.at(-1)).toBe('Koniec sesji.');
  });

  it(`${CALM_ATTEMPTS_TO_PASS}. ukończone Wyciszenie zalicza Etap także po „nie”`, async () => {
    const { io, said } = scriptedIO(['nie', 'nie']);
    await runProtocol(io, { calm: [full(false), full(false)] });
    expect(said.join(' ')).toContain(
      'To normalne. Wrażenia przychodzą z czasem. Możemy iść dalej: krótkie wyciszenie będzie otwierać każdą sesję.',
    );
    expect(said).toContain('Przejść do światła?');
  });

  it('po „tak” na przejście: objaśnienie i Seria Światła bez drugiego Wyciszenia', async () => {
    const { io, said } = scriptedIO(['tak', 'tak', ...Array(10).fill(correct), 'nie']);
    const result = await runProtocol(io);
    expect(said.join(' ')).toContain(STAGE_GUIDE_SWIATLO);
    expect(said).not.toContain(CALM_SHORT[0].say);
    expect(result.series.map((s) => [s.exerciseId, s.trials.length])).toEqual([['swiatlo', PROTOCOL_SERIES_LENGTH]]);
  });

  it('Etap Ćwiczenia: zapowiedź, objaśnienie, krótkie Wyciszenie, Seria; „Jeszcze jedna seria?” aż do Opanowania', async () => {
    const script = [...Array(10).fill(correct), 'tak', ...Array(10).fill(correct), 'nie'];
    const wrong = (id: string | null) => (id === 'jasno' ? 'ciemno' : 'jasno');
    script.splice(0, 3, wrong, wrong, wrong); // pierwsza Seria 7/10 — za mało
    const { io, said } = scriptedIO(script);
    const recorded: CalmResult[] = [];
    const result = await runProtocol(io, { calm: [full(true)], onCalmComplete: (c) => recorded.push(c) });

    expect(said.join(' ')).toMatch(
      new RegExp(`^${escape(['Etap drugi z pięciu: światło.', STAGE_GUIDE_SWIATLO, CALM_SHORT[0].say].join(' '))}`),
    );
    expect(said).toContain(ANOTHER_SERIES);
    expect(said).toContain(MASTERED);
    expect(said).toContain('Przejść do kolorów?');
    expect(recorded).toEqual([expect.objectContaining({ kind: 'short', completed: true, noticed: null })]);
    expect(result.series.map((s) => s.exerciseId)).toEqual(['swiatlo', 'swiatlo']);
  });

  it('przytrzymanie w długiej ciszy kończy Sesję i zapisuje nieukończone Wyciszenie', async () => {
    const { io, said } = scriptedIO([]);
    let pauses = 0;
    io.pause = async () => {
      if (++pauses === 5) throw new EndSession();
    };
    const recorded: CalmResult[] = [];
    const result = await runProtocol(io, { onCalmComplete: (c) => recorded.push(c) });
    expect(recorded).toEqual([expect.objectContaining({ completed: false, noticed: null })]);
    expect(result.series).toEqual([]);
    expect(said.at(-1)).toBe('Koniec sesji.');
  });

  it('Wolny wybór Wyciszenia: pytanie, odpowiedź, koniec — bez przejścia dalej', async () => {
    const { io, said } = scriptedIO(['powtórz', 'tak']);
    const calm = await runCalmSession(io);
    expect(said.filter((t) => t === NOTICE_QUESTION)).toHaveLength(2);
    expect(calm).toMatchObject({ noticed: true });
    expect(said).not.toContain('Przejść do światła?');
    expect(said.at(-1)).toBe('Koniec sesji.');
  });

  it('Wolny wybór Ćwiczenia: zaczyna od wybranego, na jego bieżącym Poziomie', async () => {
    const { io, said } = scriptedIO(['koniec']);
    await runSession(io, { seriesLength: 5, exercise: 'ksztalty', history: [series('ksztalty', 2, 10)] });
    expect(said[0]).toBe('Ćwiczenie: kształty. Poziom drugi. Do wyboru: koło, krzyż albo trójkąt. 5 prób.');
  });

  it('każdy odcinek, który mówi Protokół, ma nagranie', async () => {
    const known = new Set(allPhrases());
    const scenarios: Array<[Line[], CalmResult[]]> = [
      [['powtórz', 'tak', 'tak', ...Array(10).fill(correct), 'tak', correct, 'koniec'], []],
      [['nie'], []],
      [['nie', 'tak', 'koniec'], [full(false), full(false)]],
      [[...Array(10).fill(correct), 'nie'], [full(true)]],
    ];
    for (const [script, calm] of scenarios) {
      const { io, said } = scriptedIO(script);
      await runProtocol(io, { calm, intro: true });
      for (const segment of said.flatMap(splitSegments)) expect(known, segment).toContain(segment);
    }
    for (const stage of STAGES.slice(1)) {
      const history = EXERCISES.slice(0, STAGES.indexOf(stage) - 1).flatMap((e) =>
        e.levels.map((c) => series(e.id, c, 10)),
      );
      const { io, said } = scriptedIO(['koniec']);
      await runProtocol(io, { calm: [full(true)], history });
      for (const segment of said.flatMap(splitSegments)) expect(known, `${stage}: ${segment}`).toContain(segment);
    }
  });
});

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('spokojna narracja', () => {
  it('zdanie po zdaniu: po zdaniu dłuższy oddech, po dwukropku krótszy, po ostatnim nic', async () => {
    const events: string[] = [];
    const io: SessionIO = {
      show: () => {},
      say: async (t) => void events.push(t),
      cue: async () => {},
      pause: async (ms) => void events.push(`cisza ${ms}`),
      listen: async () => [],
    };
    await sayCalmly(io, 'Opuść prawą dłoń. Teraz lewa: ten sam powolny ruch.');
    expect(events).toEqual([
      'Opuść prawą dłoń.',
      `cisza ${CALM_GAP_MS.sentence}`,
      'Teraz lewa:',
      `cisza ${CALM_GAP_MS.colon}`,
      'ten sam powolny ruch.',
    ]);
  });

  it('wolniej nagrane są Wyciszenie, zapowiedzi i objaśnienia Etapów, ale nie Próby', () => {
    const slow = new Set(calmPhrases());
    const all = new Set(allPhrases());
    for (const p of slow) expect(all, p).toContain(p);
    expect(slow).toContain('Wyciszenie i kontury dłoni.');
    expect(slow).toContain('Etap drugi z pięciu:');
    expect(slow).toContain('Ekran wypełni jeden kolor.');
    expect(slow).not.toContain('Kolor gotowy.');
    expect(slow).not.toContain('Dobrze.');
  });
});

const STAGE_GUIDE_SWIATLO =
  'Ekran będzie cały jasny albo cały ciemny. Nie wypatruj, tylko poczuj i powiedz: jasno albo ciemno.';

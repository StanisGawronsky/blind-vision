import { EXERCISES, type Exercise, type ExerciseId, type Stimulus } from './exercises';
import { parseLearningUtterance, parseTrialUtterance, parseYesNo, type Command, type Parsed } from './parse';

export type Cue = 'ready' | 'hit' | 'miss' | 'unknown';

/** Gest zamiast Komendy: stuknięcie w ekran albo spacja (jedno, dwa, przytrzymanie). */
export type Gesture = 'tap' | 'double' | 'hold';

/** To, co usłyszał nasłuch: warianty rozpoznania mowy (od najpewniejszego) albo Gest. */
export type Heard = string[] | Gesture;

/** Wszystko, czym Sesja dotyka świata: ekran, głos, sygnały, mikrofon. */
export interface SessionIO {
  show(stimulus: Stimulus | null): void;
  say(text: string): Promise<void>;
  cue(cue: Cue): Promise<void>;
  /**
   * Czeka na wypowiedź albo Gest. `exercise` mówi, Odpowiedzi którego Ćwiczenia się
   * spodziewamy (bez niego: same Komendy) — rozpoznawanie może zawęzić słownik.
   */
  listen(exercise?: ExerciseId): Promise<Heard>;
  pause(ms: number): Promise<void>;
}

export interface TrialResult {
  stimulusId: string;
  answerId: string;
  hit: boolean;
}

export interface SeriesResult {
  exerciseId: ExerciseId;
  startedAt: string;
  trials: TrialResult[];
  /** Planowana liczba Prób (Seria przerwana „koniec” ma ich mniej). */
  planned: number;
}

export interface SessionOptions {
  seriesLength: number;
  random?: () => number;
  now?: () => Date;
  onSeriesComplete?: (series: SeriesResult) => void;
}

export const hits = (s: SeriesResult): number => s.trials.filter((t) => t.hit).length;

/** Losuje Bodziec, nigdy ten sam dwa razy z rzędu. */
export const pickStimulus = (
  pool: Stimulus[],
  previousId: string | null,
  random: () => number,
): Stimulus => {
  const candidates = pool.filter((s) => s.id !== previousId);
  return candidates[Math.floor(random() * candidates.length)];
};

/**
 * Koniec Sesji: po Komendzie „koniec” albo rzucony przez IO, gdy Ćwiczący przerwie
 * z zewnątrz (przytrzymanie, Esc). Sesja zapisuje rozpoczętą Serię i mówi zamknięcie.
 */
export class EndSession extends Error {}

/** Pierwsze słowa Nauki — mówią też, jak przejść dalej bez słów. */
export const LEARNING_INTRO = 'Tryb nauki. Gdy będziesz gotowy na następny, powiedz dalej albo stuknij w ekran.';

/** Gest to Komenda bez słów: jedno stuknięcie = dalej, dwa = powtórz, przytrzymanie = koniec. */
const GESTURE_COMMAND: Record<Gesture, Command> = { tap: 'next', double: 'repeat', hold: 'end' };

/** Słucha i odczytuje: mowę podanym parserem, Gest wprost jako Komendę. */
const hear = async (
  io: SessionIO,
  parse: (alternatives: string[]) => Parsed,
  exercise?: ExerciseId,
): Promise<Parsed> => {
  const heard = await io.listen(exercise);
  return typeof heard === 'string' ? { kind: 'command', command: GESTURE_COMMAND[heard] } : parse(heard);
};

const BLANK_MS = 800;

/** Jedna Próba. Zwraca wynik albo rzuca EndSession po „koniec”. */
const runTrial = async (io: SessionIO, exercise: Exercise, stimulus: Stimulus): Promise<TrialResult> => {
  io.show(null);
  await io.pause(BLANK_MS);
  io.show(stimulus);
  await io.cue('ready');
  await io.say(exercise.readyPhrase);
  for (;;) {
    const parsed = await hear(io, (alts) => parseTrialUtterance(alts, exercise), exercise.id);
    if (parsed.kind === 'command' && parsed.command === 'end') throw new EndSession();
    // Stuknięcie w Próbie nic nie robi — Odpowiedź daje się tylko głosem.
    if (parsed.kind === 'command' && parsed.command === 'next') continue;
    if (parsed.kind === 'command' && parsed.command === 'repeat') {
      await io.say(exercise.readyPhrase);
      continue;
    }
    if (parsed.kind !== 'answer') {
      await io.cue('unknown');
      await io.say('Nie zrozumiałem, powtórz.');
      continue;
    }
    const hit = parsed.stimulusId === stimulus.id;
    await io.cue(hit ? 'hit' : 'miss');
    await io.say(hit ? 'Dobrze.' : `Nie. ${stimulus.reveal}`);
    return { stimulusId: stimulus.id, answerId: parsed.stimulusId, hit };
  }
};

/**
 * Pyta, czy przejść dalej, aż do skutku. „tak”/stuknięcie → true; „nie”, „powtórz”
 * i podwójne stuknięcie → false (ta sama Seria jeszcze raz); „koniec” rzuca EndSession.
 */
const askYesNo = async (io: SessionIO, question: string): Promise<boolean> => {
  await io.say(question);
  for (;;) {
    const parsed = await hear(io, parseYesNo);
    if (parsed.kind === 'command') {
      if (parsed.command === 'end') throw new EndSession();
      if (parsed.command === 'yes' || parsed.command === 'next') return true;
      return false;
    }
    await io.cue('unknown');
    await io.say('Powiedz tak albo nie.');
  }
};

/** 1 próba, 2–4 próby, 5–21 prób, 22 próby… */
export const trialsWord = (n: number): string => {
  if (n === 1) return 'próba';
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? 'próby' : 'prób';
};

const scorePhrase = (exercise: Exercise, s: SeriesResult): string =>
  `${exercise.name}: ${hits(s)} na ${s.trials.length}.`;

/**
 * Cała Sesja: Kolory → Kształty → Napisy, po każdej Serii pytanie o przejście dalej
 * („nie” powtarza Serię tego samego Ćwiczenia). Kończy się po Napisach albo po „koniec”
 * podsumowaniem głosem. Zwraca wszystkie Serie (także przerwaną, jeśli miała Próby).
 */
export const runSession = async (io: SessionIO, options: SessionOptions): Promise<SeriesResult[]> => {
  const random = options.random ?? Math.random;
  const now = options.now ?? (() => new Date());
  const done: SeriesResult[] = [];
  let exIndex = 0;
  let current: SeriesResult | null = null;

  const finish = (series: SeriesResult) => {
    done.push(series);
    options.onSeriesComplete?.(series);
  };

  try {
    for (;;) {
      const exercise = EXERCISES[exIndex];
      await io.say(`Ćwiczenie: ${exercise.name.toLowerCase()}. ${options.seriesLength} ${trialsWord(options.seriesLength)}.`);
      current = { exerciseId: exercise.id, startedAt: now().toISOString(), trials: [], planned: options.seriesLength };
      let previous: string | null = null;
      for (let i = 0; i < options.seriesLength; i++) {
        const stimulus = pickStimulus(exercise.stimuli, previous, random);
        previous = stimulus.id;
        current.trials.push(await runTrial(io, exercise, stimulus));
      }
      const series = current;
      current = null;
      finish(series);
      io.show(null);
      await io.say(`Koniec serii. Wynik: ${hits(series)} na ${series.trials.length}.`);

      const next = EXERCISES[exIndex + 1];
      if (!next) break;
      if (await askYesNo(io, `Przejść do ${next.genitive}?`)) exIndex++;
      else await io.say(`Powtarzamy ${exercise.name.toLowerCase()}.`);
    }
  } catch (e) {
    if (!(e instanceof EndSession)) throw e;
    const partial = current as SeriesResult | null;
    if (partial && partial.trials.length > 0) finish(partial);
  }

  io.show(null);
  if (done.length === 0) {
    await io.say('Koniec sesji.');
  } else {
    const lines = done.map((s) => scorePhrase(EXERCISES.find((e) => e.id === s.exerciseId)!, s));
    await io.say(`Koniec sesji. Podsumowanie. ${lines.join(' ')}`);
  }
  return done;
};

/** Jeden Pokaz: Bodziec na ekranie z nazwą, aż padnie „dalej”. Rzuca EndSession po „koniec”. */
const runShowing = async (io: SessionIO, exercise: Exercise, stimulus: Stimulus): Promise<void> => {
  io.show(null);
  await io.pause(BLANK_MS);
  io.show(stimulus);
  await io.cue('ready');
  await io.say(stimulus.present);
  for (;;) {
    const parsed = await hear(io, (alts) => parseLearningUtterance(alts, exercise), exercise.id);
    if (parsed.kind === 'command' && parsed.command === 'end') throw new EndSession();
    if (parsed.kind === 'command' && parsed.command === 'next') return;
    if (parsed.kind === 'command' && parsed.command === 'repeat') {
      await io.say(stimulus.present);
      continue;
    }
    await io.cue('unknown');
    await io.say('Powiedz dalej albo powtórz.');
  }
};

/**
 * Sesja w Trybie Nauki: Kolory → Kształty → Napisy, w każdym Ćwiczeniu Pokaz każdego
 * Bodźca po kolei. Po Ćwiczeniu pytanie o przejście dalej („nie” powtarza Naukę tego
 * Ćwiczenia). Bez Odpowiedzi i bez Wyniku — nic nie trafia do historii.
 */
export const runLearning = async (io: SessionIO): Promise<void> => {
  let exIndex = 0;
  try {
    await io.say(LEARNING_INTRO);
    for (;;) {
      const exercise = EXERCISES[exIndex];
      await io.say(`Ćwiczenie: ${exercise.name.toLowerCase()}.`);
      for (const stimulus of exercise.stimuli) await runShowing(io, exercise, stimulus);
      io.show(null);
      const next = EXERCISES[exIndex + 1];
      if (!next) break;
      if (await askYesNo(io, `Przejść do ${next.genitive}?`)) exIndex++;
      else await io.say(`Powtarzamy ${exercise.name.toLowerCase()}.`);
    }
  } catch (e) {
    if (!(e instanceof EndSession)) throw e;
  }
  io.show(null);
  await io.say('Koniec nauki.');
};

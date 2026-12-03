import { EXERCISES, type Exercise, type ExerciseId, type Stimulus } from './exercises';
import { parseLearningUtterance, parseTrialUtterance, parseYesNo, type Command, type Parsed } from './parse';
import { progressOf, startExercise } from './progress';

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
  /** Ile Bodźców było w grze (Poziom); brak w Seriach sprzed Poziomów — wtedy wszystkie. */
  choices?: number;
}

export interface SessionOptions {
  seriesLength: number;
  /** Wcześniejsze Serie — z nich liczą się Poziomy i Ćwiczenie, od którego zaczynamy. */
  history?: SeriesResult[];
  /** Powiedzieć na początku krótkie wprowadzenie (pierwsza Sesja). */
  intro?: boolean;
  /** Od którego Ćwiczenia zacząć (Wolny wybór); bez tego — od pierwszego nieopanowanego. */
  exercise?: ExerciseId;
  /**
   * Prowadzenie Protokołu: po Serii nieopanowanego Ćwiczenia pytanie „Jeszcze jedna seria?”
   * („nie” kończy), a przejście dalej dopiero po Opanowaniu.
   */
  guided?: boolean;
  random?: () => number;
  now?: () => Date;
  onSeriesComplete?: (series: SeriesResult) => void;
}

export const hits = (s: SeriesResult): number => s.trials.filter((t) => t.hit).length;

/**
 * Losuje Bodziec z puli, każdy z tą samą szansą, także ten sam co poprzednio. Zakaz powtórek
 * przy dwóch Bodźcach dawałby czyste naprzemienne jasno–ciemno (do odgadnięcia bez patrzenia),
 * a przy większej puli zawyżałby Poziom zgadywania ponad 1 / liczba Bodźców.
 */
export const pickStimulus = (pool: Stimulus[], random: () => number): Stimulus =>
  pool[Math.min(Math.floor(random() * pool.length), pool.length - 1)];

/**
 * Koniec Sesji: po Komendzie „koniec” albo rzucony przez IO, gdy Ćwiczący przerwie
 * z zewnątrz (zakończenie z Pauzy). Sesja zapisuje rozpoczętą Serię i mówi zamknięcie.
 */
export class EndSession extends Error {}

/** Pierwsze słowa Nauki — mówią też, jak przejść dalej bez słów. */
export const LEARNING_INTRO = 'Tryb nauki. Gdy będziesz gotowy na następny, powiedz dalej albo stuknij w ekran.';

/** Mówione wprowadzenie przed pierwszą Sesją: jak podchodzić do ćwiczeń. */
export const SPOKEN_INTRO =
  'Kilka słów na start. Rozluźnij się i oddychaj spokojnie. Nie zgaduj na siłę: powiedz pierwsze wrażenie. Pomyłki są częścią nauki.';

export const LEVEL_UP = 'Brawo! Następny poziom.';
/** Pytanie po Serii w Protokole, dopóki Ćwiczenie nie jest Opanowane. */
export const ANOTHER_SERIES = 'Jeszcze jedna seria?';
export const MASTERED = 'Brawo! Ćwiczenie opanowane.';

export const ORDINALS = ['pierwszy', 'drugi', 'trzeci', 'czwarty', 'piąty', 'szósty'];

/** „Poziom drugi.” — tylko dla Ćwiczeń z więcej niż jednym Poziomem. */
export const levelPhrase = (exercise: Exercise, level: number): string =>
  exercise.levels.length > 1 ? `Poziom ${ORDINALS[level]}.` : '';

/** „Do wyboru: czerwony, niebieski albo żółty.” — Bodźce w grze. */
export const choicesPhrase = (exercise: Exercise, choices: number): string => {
  const names = exercise.stimuli.slice(0, choices).map((s) => s.spoken);
  return `Do wyboru: ${names.slice(0, -1).join(', ')} albo ${names.at(-1)}.`;
};

/**
 * Gest to Komenda bez słów: jedno stuknięcie = dalej, dwa = powtórz. Przytrzymanie przechwytuje
 * wcześniej ekran sesji jako Pauzę; gdyby jednak doszło tutaj — koniec.
 */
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

/** Jedna Próba. Zwraca wynik albo rzuca EndSession po „koniec”. `choices`: ile Bodźców jest w grze. */
const runTrial = async (io: SessionIO, exercise: Exercise, stimulus: Stimulus, choices: number): Promise<TrialResult> => {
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
    // Bodziec spoza Poziomu nie jest Pudłem — przypominamy, z czego wybierać.
    if (!exercise.stimuli.slice(0, choices).some((s) => s.id === parsed.stimulusId)) {
      await io.cue('unknown');
      await io.say(choicesPhrase(exercise, choices));
      continue;
    }
    const hit = parsed.stimulusId === stimulus.id;
    await io.cue(hit ? 'hit' : 'miss');
    await io.say(hit ? 'Dobrze.' : `Nie. ${stimulus.reveal}`);
    return { stimulusId: stimulus.id, answerId: parsed.stimulusId, hit };
  }
};

/**
 * Zadaje pytanie tak/nie aż do skutku. „tak”/stuknięcie → 'yes', „nie” → 'no',
 * „powtórz”/podwójne stuknięcie → 'repeat'; „koniec” rzuca EndSession.
 */
export const askYesNo = async (io: SessionIO, question: string): Promise<'yes' | 'no' | 'repeat'> => {
  await io.say(question);
  for (;;) {
    const parsed = await hear(io, parseYesNo);
    if (parsed.kind === 'command') {
      if (parsed.command === 'end') throw new EndSession();
      if (parsed.command === 'yes' || parsed.command === 'next') return 'yes';
      return parsed.command === 'no' ? 'no' : 'repeat';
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
 * Cała Sesja: Światło → Kolory → Kształty → Napisy, od pierwszego nieopanowanego Ćwiczenia,
 * każda Seria na bieżącym Poziomie. Po Serii ewentualnie „Następny poziom” i pytanie
 * o przejście dalej („nie” powtarza Serię tego samego Ćwiczenia). Kończy się po Napisach
 * albo po „koniec” podsumowaniem głosem. Zwraca wszystkie Serie (także przerwaną, jeśli miała Próby).
 */
export const runSession = async (io: SessionIO, options: SessionOptions): Promise<SeriesResult[]> => {
  const random = options.random ?? Math.random;
  const now = options.now ?? (() => new Date());
  const history = options.history ?? [];
  const done: SeriesResult[] = [];
  let exIndex = EXERCISES.findIndex((e) => e.id === (options.exercise ?? startExercise(history)));
  let current: SeriesResult | null = null;

  const finish = (series: SeriesResult) => {
    done.push(series);
    options.onSeriesComplete?.(series);
  };

  try {
    if (options.intro) await io.say(SPOKEN_INTRO);
    for (;;) {
      const exercise = EXERCISES[exIndex];
      const before = progressOf(exercise, [...history, ...done]);
      const n = options.seriesLength;
      const opening = [
        `Ćwiczenie: ${exercise.name.toLowerCase()}.`,
        levelPhrase(exercise, before.level),
        choicesPhrase(exercise, before.choices),
        `${n} ${trialsWord(n)}.`,
      ];
      await io.say(opening.filter(Boolean).join(' '));
      current = {
        exerciseId: exercise.id,
        startedAt: now().toISOString(),
        trials: [],
        planned: n,
        choices: before.choices,
      };
      const pool = exercise.stimuli.slice(0, before.choices);
      for (let i = 0; i < n; i++) {
        const stimulus = pickStimulus(pool, random);
        current.trials.push(await runTrial(io, exercise, stimulus, before.choices));
      }
      const series = current;
      current = null;
      finish(series);
      io.show(null);
      await io.say(`Koniec serii. Wynik: ${hits(series)} na ${series.trials.length}.`);
      const after = progressOf(exercise, [...history, ...done]);
      if (after.mastered && !before.mastered) await io.say(MASTERED);
      else if (after.level > before.level) await io.say(LEVEL_UP);

      const next = EXERCISES[exIndex + 1];
      if (options.guided && !after.mastered) {
        // Protokół: zostajemy przy Ćwiczeniu, aż będzie Opanowane.
        if ((await askYesNo(io, ANOTHER_SERIES)) === 'no') break;
        continue;
      }
      if (!next) break;
      const answer = await askYesNo(io, `Przejść do ${next.genitive}?`);
      if (answer === 'yes') exIndex++;
      else if (answer === 'no' && options.guided) break; // Protokół: na dziś wystarczy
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
 * Sesja w Trybie Nauki: Światło → Kolory → Kształty → Napisy, w każdym Ćwiczeniu Pokaz każdego
 * Bodźca po kolei. Po Ćwiczeniu pytanie o przejście dalej („nie” powtarza Naukę tego
 * Ćwiczenia). Bez Odpowiedzi i bez Wyniku — nic nie trafia do historii.
 */
export const runLearning = async (
  io: SessionIO,
  options: { intro?: boolean; exercise?: ExerciseId } = {},
): Promise<void> => {
  let exIndex = Math.max(0, EXERCISES.findIndex((e) => e.id === options.exercise));
  try {
    if (options.intro) await io.say(SPOKEN_INTRO);
    await io.say(LEARNING_INTRO);
    for (;;) {
      const exercise = EXERCISES[exIndex];
      await io.say(`Ćwiczenie: ${exercise.name.toLowerCase()}.`);
      for (const stimulus of exercise.stimuli) await runShowing(io, exercise, stimulus);
      io.show(null);
      const next = EXERCISES[exIndex + 1];
      if (!next) break;
      if ((await askYesNo(io, `Przejść do ${next.genitive}?`)) === 'yes') exIndex++;
      else await io.say(`Powtarzamy ${exercise.name.toLowerCase()}.`);
    }
  } catch (e) {
    if (!(e instanceof EndSession)) throw e;
  }
  io.show(null);
  await io.say('Koniec nauki.');
};

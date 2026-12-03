// Protokół: prowadzona ścieżka treningu. Etapy w stałej kolejności — Wyciszenie, potem Ćwiczenia.
// Lektor sam wybiera bieżący Etap i Poziom, objaśnia go i prowadzi Sesję od początku do końca.
import { calmPassed, runCalm, sayCalmly, type CalmResult } from './calm';
import { EXERCISES, exerciseById, type ExerciseId } from './exercises';
import { progressOf, startExercise } from './progress';
import {
  askYesNo,
  EndSession,
  ORDINALS,
  runSession,
  SPOKEN_INTRO,
  type SeriesResult,
  type SessionIO,
  type SessionOptions,
} from './session';

export type StageId = 'wyciszenie' | ExerciseId;

export const STAGES: StageId[] = ['wyciszenie', ...EXERCISES.map((e) => e.id)];

/** Ile Prób ma Seria w Protokole — tyle, ile okno, z którego liczą się Poziomy. */
export const PROTOCOL_SERIES_LENGTH = 10;

export const stageName = (id: StageId): string => (id === 'wyciszenie' ? 'Wyciszenie' : exerciseById(id).name);

/** „Etap drugi z pięciu: światło.” */
export const stageAnnouncement = (id: StageId): string =>
  `Etap ${ORDINALS[STAGES.indexOf(id)]} z pięciu: ${stageName(id).toLowerCase()}.`;

/** Co lektor (i ekran) mówi o Ćwiczeniu, zanim ruszy Seria. */
export const STAGE_GUIDES: Record<ExerciseId, string> = {
  swiatlo: 'Ekran będzie cały jasny albo cały ciemny. Nie wypatruj, tylko poczuj i powiedz: jasno albo ciemno.',
  kolory: 'Ekran wypełni jeden kolor. Powiedz pierwszy kolor, który przyjdzie Ci do głowy.',
  ksztalty: 'Na czarnym ekranie pojawi się biały kształt. Powiedz jego nazwę.',
  napisy: 'Na ekranie pojawi się duża litera. Powiedz ją, na przykład: o albo te.',
};

/** Bieżący Etap: Wyciszenie, dopóki niezaliczone, potem pierwsze nieopanowane Ćwiczenie. */
export const protocolStage = (history: SeriesResult[], calm: CalmResult[]): StageId =>
  calmPassed(calm) ? startExercise(history) : 'wyciszenie';

export interface ProtocolPlan {
  stage: StageId;
  /** Numer Etapu od 0. */
  index: number;
  title: string;
  /** „poziom 2 z 4” albo null. */
  level: string | null;
  /** Co zrobić dziś, krok po kroku — instrukcja na ekranie startowym. */
  steps: string[];
  stages: { id: StageId; name: string; state: 'done' | 'current' | 'next' }[];
}

/** Plan najbliższej Sesji Protokołu — do pokazania na ekranie startowym. */
export const protocolPlan = (history: SeriesResult[], calm: CalmResult[]): ProtocolPlan => {
  const stage = protocolStage(history, calm);
  const done = (id: StageId) =>
    id === 'wyciszenie' ? calmPassed(calm) : progressOf(exerciseById(id), history).mastered;
  const stages = STAGES.map((id) => ({
    id,
    name: stageName(id),
    state: id === stage ? ('current' as const) : done(id) ? ('done' as const) : ('next' as const),
  }));
  const base = { stage, index: STAGES.indexOf(stage), stages };
  if (stage === 'wyciszenie') {
    return {
      ...base,
      title: 'Wyciszenie',
      level: null,
      steps: [
        'Zgaś światło i zasłoń okna: im ciemniej, tym lepiej.',
        'Załóż szczelną opaskę, zamknij pod nią oczy i usiądź wygodnie.',
        'Około 10 minut: lektor prowadzi, Ty powoli poruszasz dłonią przed twarzą i obserwujesz, czy pojawia się cień, poświata albo jej zarys.',
        'Nie patrz oczami i nie zgaduj. Pierwszy zarys zwykle przychodzi po kilku minutach.',
        'Na koniec, nie wstając, dotkniesz przedmiotu obok i powiesz „tak” albo „nie”: czy coś zauważyłeś.',
      ],
    };
  }
  const exercise = exerciseById(stage);
  const progress = progressOf(exercise, history);
  const level = exercise.levels.length > 1 ? `poziom ${progress.level + 1} z ${exercise.levels.length}` : null;
  const names = exercise.stimuli.slice(0, progress.choices).map((s) => s.label).join(', ');
  return {
    ...base,
    title: exercise.name,
    level,
    steps: [
      'Zgaś światło i załóż opaskę.',
      'Krótkie wyciszenie z dłońmi, około 2 minut.',
      STAGE_GUIDES[stage],
      `Serie po ${PROTOCOL_SERIES_LENGTH} prób${level ? `, ${level}` : ''}. Do wyboru: ${names}.`,
      'Po serii powiesz „tak”, żeby zrobić kolejną, albo „nie”, żeby skończyć.',
    ],
  };
};

export interface ProtocolOptions extends Omit<SessionOptions, 'seriesLength' | 'exercise' | 'guided'> {
  /** Wcześniejsze Wyciszenia. */
  calm?: CalmResult[];
  onCalmComplete?: (c: CalmResult) => void;
}

export interface ProtocolResult {
  series: SeriesResult[];
  calm: CalmResult | null;
}

/**
 * Sesja Protokołu. Etap Wyciszenia: pełne Wyciszenie z pytaniem; po zaliczeniu — propozycja
 * przejścia do pierwszego Ćwiczenia. Etap Ćwiczenia: objaśnienie, krótkie Wyciszenie i Serie
 * na bieżącym Poziomie, „Jeszcze jedna seria?” aż do Opanowania.
 */
export const runProtocol = async (io: SessionIO, options: ProtocolOptions = {}): Promise<ProtocolResult> => {
  const history = options.history ?? [];
  const calmHistory = options.calm ?? [];
  const stage = protocolStage(history, calmHistory);
  let calm: CalmResult | null = null;
  const onDone = (c: CalmResult) => {
    calm = c;
    options.onCalmComplete?.(c);
  };
  try {
    if (options.intro) await sayCalmly(io, SPOKEN_INTRO);
    await sayCalmly(io, stageAnnouncement(stage));
    if (stage === 'wyciszenie') {
      const result = await runCalm(io, 'full', { history: calmHistory, now: options.now, onDone });
      const first = EXERCISES[0];
      const go =
        calmPassed([...calmHistory, result]) && (await askYesNo(io, `Przejść do ${first.genitive}?`)) === 'yes';
      if (!go) {
        await io.say('Koniec sesji.');
        return { series: [], calm };
      }
      await sayCalmly(io, STAGE_GUIDES[first.id]);
    } else {
      await sayCalmly(io, STAGE_GUIDES[stage]);
      await runCalm(io, 'short', { now: options.now, onDone });
    }
  } catch (e) {
    if (!(e instanceof EndSession)) throw e;
    await io.say('Koniec sesji.');
    return { series: [], calm };
  }
  const series = await runSession(io, {
    ...options,
    intro: false,
    guided: true,
    seriesLength: PROTOCOL_SERIES_LENGTH,
  });
  return { series, calm };
};

/** Wolny wybór Wyciszenia: pełne Wyciszenie z pytaniem, bez przechodzenia dalej. */
export const runCalmSession = async (io: SessionIO, options: ProtocolOptions = {}): Promise<CalmResult | null> => {
  let calm: CalmResult | null = null;
  try {
    if (options.intro) await sayCalmly(io, SPOKEN_INTRO);
    await runCalm(io, 'full', {
      history: options.calm ?? [],
      now: options.now,
      onDone: (c) => {
        calm = c;
        options.onCalmComplete?.(c);
      },
    });
  } catch (e) {
    if (!(e instanceof EndSession)) throw e;
  }
  await io.say('Koniec sesji.');
  return calm;
};

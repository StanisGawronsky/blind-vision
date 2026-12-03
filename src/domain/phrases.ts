import { CALM_FULL, CALM_SHORT, NOTICE_QUESTION, noticeReply } from './calm';
import { EXERCISES } from './exercises';
import { STAGE_GUIDES, STAGES, stageAnnouncement } from './protocol';
import {
  ANOTHER_SERIES,
  choicesPhrase,
  LEARNING_INTRO,
  LEVEL_UP,
  levelPhrase,
  MASTERED,
  SPOKEN_INTRO,
  trialsWord,
} from './session';

/** Co mówi głos tuż po „Start”, zanim ruszy Sesja (czas na założenie opaski). */
export const BLINDFOLD_PROMPT = 'Załóż opaskę. Zaczynamy za chwilę.';

/** Największa długość Serii, dla której mamy nagrane wyniki. */
export const MAX_SERIES_LENGTH = 20;

/**
 * Dzieli wypowiedź Sesji na odcinki, z których każdy ma osobne nagranie:
 * po kropce, pytajniku, wykrzykniku i dwukropku.
 */
export const splitSegments = (text: string): string[] =>
  text
    .split(/(?<=[.?!:])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Wszystkie odcinki, które Sesja może powiedzieć — lista do wygenerowania nagrań. */
export const allPhrases = (): string[] => {
  const out = new Set<string>([
    'Dobrze.',
    'Nie.',
    'Nie zrozumiałem, powtórz.',
    'Powiedz tak albo nie.',
    'Ćwiczenie:',
    'Koniec serii.',
    'Wynik:',
    'Koniec sesji.',
    'Podsumowanie.',
    'Powiedz dalej albo powtórz.',
    'Koniec nauki.',
  ]);
  splitSegments(BLINDFOLD_PROMPT).forEach((p) => out.add(p));
  const texts = [
    LEARNING_INTRO, SPOKEN_INTRO, LEVEL_UP, MASTERED, ANOTHER_SERIES, NOTICE_QUESTION,
    ...[true, false].flatMap((noticed) => [noticeReply(noticed, true), noticeReply(noticed, false)]),
    ...[...CALM_FULL, ...CALM_SHORT].map((step) => step.say),
    ...STAGES.map(stageAnnouncement),
    ...Object.values(STAGE_GUIDES),
  ];
  for (const text of texts) splitSegments(text).forEach((p) => out.add(p));
  for (const ex of EXERCISES) {
    ex.levels.forEach((choices, level) => {
      splitSegments(levelPhrase(ex, level)).forEach((p) => out.add(p));
      splitSegments(choicesPhrase(ex, choices)).forEach((p) => out.add(p));
    });
    out.add(ex.readyPhrase);
    out.add(`${ex.name.toLowerCase()}.`);
    out.add(`${ex.name}:`);
    // Do pierwszego Ćwiczenia pyta Protokół, po zaliczonym Wyciszeniu.
    out.add(`Przejść do ${ex.genitive}?`);
    out.add(`Powtarzamy ${ex.name.toLowerCase()}.`);
    ex.stimuli.forEach((s) => {
      out.add(s.reveal);
      out.add(s.present);
    });
  }
  for (let n = 1; n <= MAX_SERIES_LENGTH; n++) {
    out.add(`${n} ${trialsWord(n)}.`);
    for (let x = 0; x <= n; x++) out.add(`${x} na ${n}.`);
  }
  return [...out];
};

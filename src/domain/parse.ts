import type { Exercise } from './exercises';

export type Command = 'repeat' | 'end' | 'yes' | 'no' | 'next';

export type Parsed =
  | { kind: 'answer'; stimulusId: string }
  | { kind: 'command'; command: Command }
  | { kind: 'unknown' };

/** Małe litery, bez polskich znaków i interpunkcji. */
export const normalize = (text: string): string =>
  text
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const COMMAND_WORDS: Record<Command, string[]> = {
  repeat: ['powtorz', 'powtorzyc', 'repeat', 'again', 'jeszcze raz'],
  end: ['koniec', 'stop', 'zakoncz', 'konczymy', 'end', 'finish', 'quit'],
  yes: ['tak', 'yes', 'yeah', 'yep', 'ok', 'okej', 'okay', 'dobrze', 'jasne', 'sure', 'dalej'],
  no: ['nie', 'no', 'nope'],
  next: ['dalej', 'nastepny', 'nastepna', 'nastepne', 'kolejny', 'kolejna', 'kolejne', 'next', 'ok', 'okej', 'okay', 'dobrze', 'tak', 'yes'],
};

/** Pozycja (indeks słowa), na której fraza występuje w tokenach, albo -1. */
const findPhrase = (tokens: string[], phrase: string): number => {
  const parts = phrase.split(' ');
  for (let i = 0; i + parts.length <= tokens.length; i++) {
    if (parts.every((p, j) => tokens[i + j] === p)) return i;
  }
  return -1;
};

const hasCommand = (tokens: string[], command: Command): boolean =>
  COMMAND_WORDS[command].some((w) => findPhrase(tokens, w) >= 0);

/** Wszystkie wystąpienia Bodźców w wypowiedzi, w kolejności słów. */
const findAnswers = (tokens: string[], exercise: Exercise): string[] => {
  const found: string[] = [];
  tokens.forEach((token) => {
    const hit = exercise.stimuli.find(
      (s) => s.words.includes(token) || (s.stems ?? []).some((stem) => token.startsWith(stem)),
    );
    if (hit) found.push(hit.id);
  });
  return found;
};

const parseOne = (text: string, exercise: Exercise): Parsed => {
  const tokens = normalize(text).split(' ').filter(Boolean);
  if (tokens.length === 0) return { kind: 'unknown' };
  if (hasCommand(tokens, 'end')) return { kind: 'command', command: 'end' };
  const answers = findAnswers(tokens, exercise);
  if (answers.length > 0) {
    // „zielony… nie, niebieski” — wygrywa ostatnie słowo (autokorekta),
    // „A jak Adam” — wygrywa pierwsze (litera, potem słowo pomocnicze).
    const stimulusId = exercise.firstMatchWins ? answers[0] : answers[answers.length - 1];
    return { kind: 'answer', stimulusId };
  }
  if (hasCommand(tokens, 'repeat')) return { kind: 'command', command: 'repeat' };
  return { kind: 'unknown' };
};

/**
 * Odczytuje Odpowiedź albo Komendę podczas Próby.
 * Rozpoznawanie mowy daje kilka wariantów — bierzemy pierwszy, który coś znaczy.
 */
export const parseTrialUtterance = (alternatives: string[], exercise: Exercise): Parsed => {
  for (const alt of alternatives) {
    const parsed = parseOne(alt, exercise);
    if (parsed.kind !== 'unknown') return parsed;
  }
  return { kind: 'unknown' };
};

/** Odczytuje odpowiedź na pytanie tak/nie (oraz „koniec”, „powtórz”). */
export const parseYesNo = (alternatives: string[]): Parsed => {
  for (const alt of alternatives) {
    const tokens = normalize(alt).split(' ').filter(Boolean);
    if (hasCommand(tokens, 'end')) return { kind: 'command', command: 'end' };
    const yes = hasCommand(tokens, 'yes');
    const no = hasCommand(tokens, 'no');
    // „no tak” po polsku to „tak”, „no” po angielsku to „nie” — przy obu naraz dopytujemy.
    if (yes !== no) return { kind: 'command', command: yes ? 'yes' : 'no' };
    if (!yes && hasCommand(tokens, 'repeat')) return { kind: 'command', command: 'repeat' };
  }
  return { kind: 'unknown' };
};

/**
 * Odczytuje Komendę podczas Pokazu w Nauce. Powtórzenie nazwy Bodźca na głos
 * („czerwony”) też znaczy „dalej” — tak się zwykle uczy: zobacz, nazwij, następny.
 */
export const parseLearningUtterance = (alternatives: string[], exercise: Exercise): Parsed => {
  for (const alt of alternatives) {
    const tokens = normalize(alt).split(' ').filter(Boolean);
    if (hasCommand(tokens, 'end')) return { kind: 'command', command: 'end' };
    if (hasCommand(tokens, 'repeat')) return { kind: 'command', command: 'repeat' };
    if (hasCommand(tokens, 'next') || findAnswers(tokens, exercise).length > 0) {
      return { kind: 'command', command: 'next' };
    }
  }
  return { kind: 'unknown' };
};

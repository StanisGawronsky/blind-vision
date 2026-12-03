// Ćwiczenia i ich Bodźce. Słowa rozpoznawania są po normalizacji
// (małe litery, bez polskich znaków) — patrz normalize() w parse.ts.

export type ExerciseId = 'kolory' | 'ksztalty' | 'napisy';

export type ShapeKind = 'kolo' | 'kwadrat' | 'trojkat' | 'gwiazda' | 'serce' | 'krzyz';

export type Visual =
  | { kind: 'color'; css: string }
  | { kind: 'shape'; shape: ShapeKind }
  | { kind: 'letter'; char: string };

export interface Stimulus {
  id: string;
  /** Nazwa do wyświetlenia w tabelach. */
  label: string;
  /** Co mówi głos po Pudle, np. „To był czerwony”. */
  reveal: string;
  /** Co mówi głos w Nauce, np. „To jest czerwony”. */
  present: string;
  visual: Visual;
  /** Całe słowa, które liczą się jako ta Odpowiedź. */
  words: string[];
  /** Początki słów (odmiana: czerwony/czerwona/czerwień…). */
  stems?: string[];
}

export interface Exercise {
  id: ExerciseId;
  name: string;
  /** Dopełniacz do pytania „Przejść do …?”. */
  genitive: string;
  /** Co mówi głos, gdy Bodziec jest na ekranie. */
  readyPhrase: string;
  /** Czy w Odpowiedzi liczy się tylko pierwsze trafione słowo („A jak Adam”). */
  firstMatchWins: boolean;
  stimuli: Stimulus[];
}

const color = (
  id: string,
  label: string,
  css: string,
  words: string[],
  stems: string[],
): Stimulus => ({
  id,
  label,
  reveal: `To był ${label}.`,
  present: `To jest ${label}.`,
  visual: { kind: 'color', css },
  words,
  stems,
});

const shape = (
  id: ShapeKind,
  label: string,
  reveal: string,
  words: string[],
  stems: string[] = [],
): Stimulus => ({
  id,
  label,
  reveal,
  present: `To jest ${label}.`,
  visual: { kind: 'shape', shape: id },
  words,
  stems,
});

const letter = (char: string, words: string[]): Stimulus => ({
  id: char,
  label: char,
  reveal: `To była litera ${char}.`,
  present: `To jest litera ${char}.`,
  visual: { kind: 'letter', char },
  words: [char.toLowerCase(), ...words],
});

export const EXERCISES: Exercise[] = [
  {
    id: 'kolory',
    name: 'Kolory',
    genitive: 'kolorów',
    readyPhrase: 'Kolor gotowy.',
    firstMatchWins: false,
    stimuli: [
      color('czerwony', 'czerwony', '#ff0000', ['red'], ['czerwon', 'czerwien']),
      color('pomaranczowy', 'pomarańczowy', '#ff7a00', ['orange', 'oranz', 'oranzowy'], ['pomarancz']),
      color('zolty', 'żółty', '#ffe600', ['yellow'], ['zolt', 'zolc']),
      color('zielony', 'zielony', '#00b333', ['green', 'zielen'], ['zielon']),
      color('niebieski', 'niebieski', '#0044ff', ['blue', 'blekit', 'granat', 'granatowy'], ['niebiesk']),
      color('fioletowy', 'fioletowy', '#8a00e6', ['purple', 'violet', 'fiolet', 'lila'], ['fioletow', 'purpur']),
    ],
  },
  {
    id: 'ksztalty',
    name: 'Kształty',
    genitive: 'kształtów',
    readyPhrase: 'Kształt gotowy.',
    firstMatchWins: false,
    stimuli: [
      shape('kolo', 'koło', 'To było koło.', ['kolo', 'kolko', 'okrag', 'kula', 'circle', 'round', 'ball'], ['okreg']),
      shape('kwadrat', 'kwadrat', 'To był kwadrat.', ['square', 'box'], ['kwadra']),
      shape('trojkat', 'trójkąt', 'To był trójkąt.', ['triangle'], ['trojk']),
      shape('gwiazda', 'gwiazda', 'To była gwiazda.', ['star'], ['gwiazd']),
      shape('serce', 'serce', 'To było serce.', ['serce', 'serca', 'sercem', 'heart'], ['serduszk', 'serdu']),
      shape('krzyz', 'krzyż', 'To był krzyż.', ['plus', 'cross', 'x'], ['krzyz']),
    ],
  },
  {
    id: 'napisy',
    name: 'Napisy',
    genitive: 'napisów',
    readyPhrase: 'Litera gotowa.',
    firstMatchWins: true,
    stimuli: [
      letter('A', ['ah', 'ay', 'hey']),
      letter('E', ['ee', 'eh']),
      letter('I', ['eye', 'ai', 'y']),
      letter('O', ['oh', 'ou']),
      letter('T', ['te', 'tea', 'tee']),
      letter('K', ['ka', 'kay', 'okay']),
      letter('M', ['em', 'emm']),
      letter('S', ['es', 'ess', 'yes']),
      letter('L', ['el', 'ell', 'elle']),
      letter('P', ['pe', 'pee', 'pea', 'pi']),
    ],
  },
];

export const exerciseById = (id: ExerciseId): Exercise => {
  const ex = EXERCISES.find((e) => e.id === id);
  if (!ex) throw new Error(`Nieznane ćwiczenie: ${id}`);
  return ex;
};

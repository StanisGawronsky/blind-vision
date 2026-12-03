// Słowa, których słucha rozpoznawanie offline (Vosk), gdy przeglądarka nie ma własnego
// (tylko słowa ze słownika modelu — inne Vosk pomija z ostrzeżeniem w konsoli).
// (np. Chrome na iPhonie). Zawężony słownik to klucz do trafności: model wybiera tylko
// spośród tych fraz — w Próbie tylko słowa bieżącego Ćwiczenia i Komendy — a resztę
// mowy oddaje jako UNKNOWN_WORD. Pisownia polska, z ogonkami, jak w słowniku modelu.
import type { ExerciseId } from './exercises';

/** Słowo-worek Vosk na mowę spoza słownika. */
export const UNKNOWN_WORD = '[unk]';

/**
 * Słowa bez znaczenia dla aplikacji, które ludzie dokładają do odpowiedzi („to jest żółty”,
 * „chyba gwiazda”, „A jak Adam”). Muszą być w słowniku: bez nich model wpycha je w najbliższe
 * znane słowo — w testach „to jest gwiazda” dawało „koniec gwiazda”, czyli koniec Sesji.
 */
export const FILLERS = [
  'to', 'jest', 'był', 'była', 'było', 'ten', 'ta',
  'chyba', 'może', 'raczej', 'myślę', 'wiem', 'widzę', 'mi', 'się', 'coś', 'nic',
  'kolor', 'kształt', 'litera', 'jak', 'albo', 'powiedz',
  // własne słowa aplikacji — „Kolor gotowy” bez nich dawało „kolor granatowy”
  'gotowy', 'gotowa', 'gotowe',
  // literowanie: „A jak Adam”, „te jak Tomek”…
  'adam', 'ewa', 'irena', 'igła', 'ola', 'olga', 'tomek', 'tadeusz', 'karol',
  'marek', 'maria', 'stefan', 'lucyna', 'leszek', 'paweł', 'piotr',
];

const COLORS = [
  'czerwony', 'czerwona', 'czerwień',
  'pomarańczowy', 'pomarańczowa', 'pomarańcz',
  'żółty', 'żółta',
  'zielony', 'zielona', 'zieleń',
  'niebieski', 'niebieska', 'błękit', 'granatowy',
  'fioletowy', 'fioletowa', 'fiolet', 'lila', 'purpurowy',
];

const SHAPES = [
  'koło', 'kółko', 'okrąg', 'kula',
  'kwadrat', 'kwadracik',
  'trójkąt',
  'gwiazda', 'gwiazdka',
  'serce', 'serduszko',
  'krzyż', 'krzyżyk', 'plus',
];

// Polskie nazwy liter: A, E, I, O, T = „te”, K = „ka”, M = „em”, S = „es”, L = „el”, P = „pe”.
const LETTERS = ['a', 'e', 'i', 'o', 'te', 'ka', 'em', 'es', 'el', 'pe'];

const COMMANDS = [
  'dalej', 'następny', 'następna', 'kolejny', 'kolejna',
  'powtórz', 'jeszcze raz',
  'koniec', 'zakończ', 'stop',
  'tak', 'nie', 'dobrze', 'okej',
  'yes', 'no',
];

// Światło: jasno/ciemno z odmianą i bliskoznacznymi (biały, czarny, światło, ciemność).
const LIGHT = [
  'jasno', 'jasny', 'jasne', 'jasna', 'jasność', 'biały', 'białe', 'biała', 'światło',
  'ciemno', 'ciemny', 'ciemne', 'ciemna', 'ciemność', 'czarny', 'czarne', 'czarna',
];

// Odpowiedzi po angielsku: polski model zna tylko część (nie zna np. „yellow”).
const ANSWERS: Record<ExerciseId, string[]> = {
  swiatlo: [...LIGHT, 'white', 'black', 'dark', 'light', 'bright'],
  kolory: [...COLORS, 'red', 'orange', 'green', 'blue', 'violet'],
  ksztalty: [...SHAPES, 'star', 'heart', 'square', 'cross'],
  napisy: LETTERS,
};

/** Frazy dla nasłuchu: Odpowiedzi danego Ćwiczenia (jeśli podane) i Komendy. */
export const offlineGrammar = (exercise?: ExerciseId): string[] => [
  ...(exercise ? ANSWERS[exercise] : []),
  ...COMMANDS,
  ...FILLERS,
  UNKNOWN_WORD,
];

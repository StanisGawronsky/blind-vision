import { EXERCISES } from './exercises';
import { trialsWord } from './session';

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
  ]);
  for (const ex of EXERCISES) {
    out.add(ex.readyPhrase);
    out.add(`${ex.name.toLowerCase()}.`);
    out.add(`${ex.name}:`);
    out.add(`Przejść do ${ex.genitive}?`);
    out.add(`Powtarzamy ${ex.name.toLowerCase()}.`);
    ex.stimuli.forEach((s) => out.add(s.reveal));
  }
  for (let n = 1; n <= MAX_SERIES_LENGTH; n++) {
    out.add(`${n} ${trialsWord(n)}.`);
    for (let x = 0; x <= n; x++) out.add(`${x} na ${n}.`);
  }
  return [...out];
};

// Wyciszenie: prowadzony relaks w całkowitej ciemności z obserwacją ruchu własnych dłoni.
// Pierwszy Etap Protokołu (pełne, ok. 10 minut) i krótki wstęp każdej późniejszej Sesji Protokołu.
// Tekst to szkic własnymi słowami na podstawie opisu metody — do podmiany na kroki z przewodnika.
import { askYesNo, type SessionIO } from './session';

/** Jedno polecenie lektora i cisza po nim (czas na wykonanie). */
export interface CalmStep {
  say: string;
  pauseSec: number;
}

export interface CalmResult {
  startedAt: string;
  /** Pełne (Etap Protokołu, ok. 10 min) albo krótkie (wstęp do Sesji, ok. 2 min). */
  kind: 'full' | 'short';
  /** Czy lektor doprowadził Wyciszenie do końca (bez „koniec” i przytrzymania). */
  completed: boolean;
  /** Odpowiedź na pytanie po pełnym Wyciszeniu: czy Ćwiczący coś zauważył; null bez pytania. */
  noticed: boolean | null;
}

export const CALM_FULL: CalmStep[] = [
  { say: 'Wyciszenie. Około dziesięciu minut, prowadzę Cię krok po kroku.', pauseSec: 3 },
  { say: 'Usiądź wygodnie, stopy na podłodze, dłonie na kolanach. Im ciemniej wokół, tym lepiej.', pauseSec: 6 },
  { say: 'Pod opaską oczy są zamknięte i miękkie. Niczego nie wypatrujesz.', pauseSec: 8 },
  { say: 'Weź powolny wdech nosem.', pauseSec: 4 },
  { say: 'I długi, spokojny wydech.', pauseSec: 6 },
  { say: 'Jeszcze raz: wdech.', pauseSec: 4 },
  { say: 'I wydech, dłuższy niż wdech.', pauseSec: 6 },
  { say: 'Oddychaj dalej w swoim rytmie.', pauseSec: 20 },
  { say: 'Rozluźnij czoło i okolice oczu.', pauseSec: 15 },
  { say: 'Rozluźnij szczękę i ramiona.', pauseSec: 15 },
  { say: 'Poczuj ciężar dłoni na kolanach.', pauseSec: 20 },
  { say: 'Teraz po prostu przyglądaj się ciemności, bez oczekiwań.', pauseSec: 40 },
  { say: 'Ciemność może falować, mogą pojawiać się plamki albo kolory. Pozwól im być.', pauseSec: 40 },
  { say: 'Unieś prawą dłoń przed twarz, kilkanaście centymetrów od opaski.', pauseSec: 6 },
  { say: 'Poruszaj nią bardzo powoli, w prawo i w lewo.', pauseSec: 45 },
  {
    say: 'Nie szukaj jej wzrokiem. Zauważ tylko, czy w ciemności coś się zmienia, gdy dłoń przesuwa się przed twarzą.',
    pauseSec: 45,
  },
  { say: 'Powoli zbliż dłoń do twarzy i powoli ją oddal.', pauseSec: 40 },
  { say: 'Opuść prawą dłoń. Teraz lewa: ten sam powolny ruch.', pauseSec: 50 },
  { say: 'Jeśli nic nie zauważasz, to w porządku. Mózg uczy się w ciszy.', pauseSec: 40 },
  { say: 'Unieś obie dłonie. Powoli rozsuwaj je i zsuwaj przed twarzą.', pauseSec: 55 },
  { say: 'Opuść dłonie i oddychaj spokojnie.', pauseSec: 20 },
  { say: 'Zapamiętaj ten stan: spokojne oczy, uważna ciemność. Od niego będziesz zaczynać każdą sesję.', pauseSec: 4 },
];

export const CALM_SHORT: CalmStep[] = [
  { say: 'Krótkie wyciszenie.', pauseSec: 2 },
  { say: 'Weź powolny wdech nosem.', pauseSec: 4 },
  { say: 'I długi, spokojny wydech.', pauseSec: 6 },
  { say: 'Rozluźnij czoło i okolice oczu.', pauseSec: 12 },
  { say: 'Rozluźnij szczękę i ramiona.', pauseSec: 12 },
  { say: 'Unieś dłoń przed twarz i poruszaj nią bardzo powoli.', pauseSec: 45 },
  { say: 'Opuść dłoń. Zachowaj ten spokój. Zaczynamy.', pauseSec: 2 },
];

export const NOTICE_QUESTION =
  'Czy gdy dłoń się poruszała, coś się zmieniło w ciemności: ruch, cień albo jaśniejsze miejsce? Powiedz tak albo nie.';

/** Ile ukończonych pełnych Wyciszeń zalicza Etap także bez „tak” — wrażenia przychodzą z czasem. */
export const CALM_ATTEMPTS_TO_PASS = 3;

/** Czy Etap Wyciszenia jest zaliczony: „tak” po pełnym Wyciszeniu albo kilka ukończonych. */
export const calmPassed = (calm: CalmResult[]): boolean => {
  const full = calm.filter((c) => c.kind === 'full');
  return full.some((c) => c.noticed === true) || full.filter((c) => c.completed).length >= CALM_ATTEMPTS_TO_PASS;
};

/** Co mówi lektor po odpowiedzi na NOTICE_QUESTION. */
export const noticeReply = (noticed: boolean, justPassed: boolean): string =>
  noticed
    ? `Świetnie.${justPassed ? ' Wyciszenie zaliczone.' : ''}`
    : `To normalne. Wrażenia przychodzą z czasem.${justPassed ? ' Możemy iść dalej: krótkie wyciszenie będzie otwierać każdą sesję.' : ''}`;

/**
 * Prowadzi Wyciszenie: polecenia z ciszą po każdym; po pełnym — pytanie, czy Ćwiczący coś
 * zauważył, i odpowiedź lektora. Wynik trafia do `onDone` także po przerwaniu (EndSession
 * leci dalej, do wołającego).
 */
export const runCalm = async (
  io: SessionIO,
  kind: CalmResult['kind'],
  options: { history?: CalmResult[]; now?: () => Date; onDone?: (c: CalmResult) => void } = {},
): Promise<CalmResult> => {
  const now = options.now ?? (() => new Date());
  const result: CalmResult = { startedAt: now().toISOString(), kind, completed: false, noticed: null };
  try {
    for (const step of kind === 'full' ? CALM_FULL : CALM_SHORT) {
      await io.say(step.say);
      await io.pause(step.pauseSec * 1000);
    }
    result.completed = true;
    if (kind === 'full') {
      let answer = await askYesNo(io, NOTICE_QUESTION);
      while (answer === 'repeat') answer = await askYesNo(io, NOTICE_QUESTION);
      result.noticed = answer === 'yes';
      const history = options.history ?? [];
      const justPassed = !calmPassed(history) && calmPassed([...history, result]);
      await io.say(noticeReply(result.noticed, justPassed));
    }
  } finally {
    options.onDone?.(result);
  }
  return result;
};

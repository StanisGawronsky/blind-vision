// Wyciszenie: wyczuwanie cienia i konturów własnych dłoni w całkowitej ciemności, w spokoju
// i bez napinania oczu. Pierwszy Etap Protokołu (pełne, ok. 10 minut) i krótki wstęp każdej
// późniejszej Sesji Protokołu. Na podstawie ćwiczenia startowego, które Dalia Burgoin opisuje
// w materiałach Mindsight (m.in. „Mindsight At Home Tips”) — własnymi słowami. Rozszerzenie na
// przedmioty robimy na siedząco, w zasięgu ręki: wstawanie w opasce grozi upadkiem.
import { splitSegments } from './segments';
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
  /** Czy lektor doprowadził Wyciszenie do końca (bez „koniec” i zakończenia z Pauzy). */
  completed: boolean;
  /** Odpowiedź na pytanie po pełnym Wyciszeniu: czy Ćwiczący coś zauważył; null bez pytania. */
  noticed: boolean | null;
}

export const CALM_FULL: CalmStep[] = [
  { say: 'Wyciszenie i kontury dłoni. Około dziesięciu minut, prowadzę Cię krok po kroku.', pauseSec: 3 },
  { say: 'Sprawdź, czy opaska szczelnie odcina światło. Oczy pod nią są zamknięte.', pauseSec: 5 },
  { say: 'Usiądź wygodnie. Im ciemniej w pokoju, tym lepiej.', pauseSec: 5 },
  { say: 'Weź powolny wdech nosem.', pauseSec: 4 },
  { say: 'I długi, spokojny wydech.', pauseSec: 6 },
  { say: 'Rozluźnij czoło i okolice oczu.', pauseSec: 12 },
  { say: 'Rozluźnij szczękę i ramiona.', pauseSec: 12 },
  { say: 'Unieś prawą dłoń przed twarz, kilkanaście centymetrów od opaski.', pauseSec: 5 },
  { say: 'Poruszaj nią bardzo powoli, w prawo i w lewo.', pauseSec: 40 },
  { say: 'Nie patrz oczami i niczego nie zgaduj.', pauseSec: 20 },
  {
    say: 'Skieruj uwagę w przestrzeń przed sobą. Zauważ, czy pojawia się delikatny cień, poświata albo zarys poruszającej się dłoni.',
    pauseSec: 45,
  },
  { say: 'Pierwszy zarys zwykle pojawia się po kilku minutach. Nie spiesz się, po prostu obserwuj.', pauseSec: 55 },
  { say: 'Powoli zbliż dłoń do twarzy i powoli ją oddal.', pauseSec: 40 },
  { say: 'Opuść prawą dłoń. Teraz lewa: ten sam powolny ruch.', pauseSec: 45 },
  { say: 'Jeśli nic nie zauważasz, to w porządku. Mózg uczy się w ciszy.', pauseSec: 35 },
  { say: 'Unieś obie dłonie. Powoli rozsuwaj je i zsuwaj przed twarzą.', pauseSec: 45 },
  {
    say: 'Teraz, nie wstając, dotknij albo lekko opukaj przedmiot w zasięgu ręki, na przykład stół albo oparcie krzesła.',
    pauseSec: 35,
  },
  { say: 'Dotyk i dźwięk pomagają poczuć jego kształt. Zauważ, czy pojawia się jego zarys.', pauseSec: 40 },
  { say: 'Opuść dłonie i oddychaj spokojnie.', pauseSec: 15 },
  { say: 'Zapamiętaj ten stan: spokojne oczy, uważna ciemność. Od niego będziesz zaczynać każdą sesję.', pauseSec: 4 },
];

export const CALM_SHORT: CalmStep[] = [
  { say: 'Krótkie wyciszenie.', pauseSec: 2 },
  { say: 'Weź powolny wdech nosem.', pauseSec: 4 },
  { say: 'I długi, spokojny wydech.', pauseSec: 6 },
  { say: 'Rozluźnij czoło i okolice oczu.', pauseSec: 10 },
  { say: 'Unieś dłoń przed twarz i poruszaj nią bardzo powoli.', pauseSec: 40 },
  { say: 'Nie patrz oczami i niczego nie zgaduj. Obserwuj cień albo zarys dłoni.', pauseSec: 30 },
  { say: 'Opuść dłoń. Zachowaj ten spokój. Zaczynamy.', pauseSec: 2 },
];

export const NOTICE_QUESTION =
  'Czy gdy dłoń się poruszała, pojawił się cień, poświata albo zarys dłoni? Powiedz tak albo nie.';

/**
 * Oddech między zdaniami spokojnej narracji (ms): po dwukropku krótszy, po zdaniu dłuższy.
 * Zwykła mowa Sesji ma ok. pół sekundy — w transie to za szybko.
 */
export const CALM_GAP_MS = { colon: 700, sentence: 1500 };

/** Mówi tekst zdanie po zdaniu, z ciszą między zdaniami (przerywalną jak każda cisza). */
export const sayCalmly = async (io: SessionIO, text: string): Promise<void> => {
  const segments = splitSegments(text);
  for (let i = 0; i < segments.length; i++) {
    await io.say(segments[i]);
    if (i < segments.length - 1) {
      await io.pause(segments[i].endsWith(':') ? CALM_GAP_MS.colon : CALM_GAP_MS.sentence);
    }
  }
};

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
      await sayCalmly(io, step.say);
      await io.pause(step.pauseSec * 1000);
    }
    result.completed = true;
    if (kind === 'full') {
      let answer = await askYesNo(io, NOTICE_QUESTION);
      while (answer === 'repeat') answer = await askYesNo(io, NOTICE_QUESTION);
      result.noticed = answer === 'yes';
      const history = options.history ?? [];
      const justPassed = !calmPassed(history) && calmPassed([...history, result]);
      await sayCalmly(io, noticeReply(result.noticed, justPassed));
    }
  } finally {
    options.onDone?.(result);
  }
  return result;
};

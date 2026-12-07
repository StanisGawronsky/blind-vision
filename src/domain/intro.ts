// Wprowadzenie na ekranie startowym: czym są ćwiczenia, jak do nich podchodzić, jak robić postęp.
// Własnymi słowami, z podaniem źródła — aplikacja nie jest oficjalnym narzędziem autorki metody.
import { EXERCISES } from './exercises';
import { passHits, WINDOW } from './progress';

export interface IntroSection {
  title: string;
  paragraphs: string[];
  points: string[];
}

const order = EXERCISES.map((e) => e.name).join(' → ');

export const INTRO: IntroSection[] = [
  {
    title: 'Czym to jest',
    paragraphs: [
      'Ćwiczysz rozpoznawanie tego, co jest na ekranie, z zasłoniętymi oczami: najpierw samą jasność, potem kolory, kształty, a na końcu litery.',
      'Traktuj to jak trening uwagi i wyobraźni, nie egzamin. Wynik ma Ci tylko pokazać, czy idziesz do przodu.',
    ],
    points: [],
  },
  {
    title: 'Jak podchodzić',
    paragraphs: [],
    points: [
      'Zacznij od kilku spokojnych oddechów i rozluźnij ramiona.',
      'Opaska ma być szczelna, a oczy pod nią zamknięte.',
      'Mów pierwsze wrażenie. Nie zgaduj na siłę i nie analizuj.',
      'Pomyłka to informacja, nie porażka: głos powie, co było, a Ty zapamiętaj to wrażenie.',
      'Krótko i często: kilka Serii dziennie daje więcej niż jedna długa Sesja raz w tygodniu.',
      'Kończ, zanim się zmęczysz albo zniechęcisz.',
    ],
  },
  {
    title: 'Jak robić postęp',
    paragraphs: [],
    points: [
      `Kolejność: ${order}. Sesja zaczyna się od pierwszego Ćwiczenia, którego jeszcze nie opanowałeś.`,
      `W każdej Serii w grze są wszystkie Bodźce Ćwiczenia: 6 kolorów, 6 kształtów, 10 liter.`,
      `Ćwiczenie jest opanowane, gdy w ostatnich ${WINDOW} Próbach trafisz ${passHits(6)} (w Świetle, gdzie są tylko dwa Bodźce: ${passHits(2)}). Wtedy przechodzisz dalej.`,
      'Tryb nauki pokazuje każdy Bodziec z nazwą: dobry na rozgrzewkę i wtedy, gdy coś Ci się myli.',
      'W historii linia zgadywania pokazuje, ile dałoby samo zgadywanie. Wynik wyraźnie nad nią znaczy, że coś się dzieje.',
    ],
  },
];

export const INTRO_SOURCE = {
  text: 'Na podstawie podejścia Mindsight Dalii Burgoin. Aplikacja nie jest jej oficjalnym narzędziem; bezpłatny przewodnik jest na jej stronie.',
  url: 'https://www.daliaburgoin.com/mindsight-path-free-guide',
};

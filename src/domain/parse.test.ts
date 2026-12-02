import { describe, expect, it } from 'vitest';
import { exerciseById } from './exercises';
import { normalize, parseTrialUtterance, parseYesNo } from './parse';

const kolory = exerciseById('kolory');
const ksztalty = exerciseById('ksztalty');
const napisy = exerciseById('napisy');

const answer = (stimulusId: string) => ({ kind: 'answer', stimulusId });
const command = (c: string) => ({ kind: 'command', command: c });

describe('normalize', () => {
  it('usuwa polskie znaki i interpunkcję', () => {
    expect(normalize('Żółty!  Łódź, Ćma.')).toBe('zolty lodz cma');
  });
});

describe('parseTrialUtterance — Kolory', () => {
  it.each([
    ['czerwony', 'czerwony'],
    ['Czerwona', 'czerwony'],
    ['to jest czerwień', 'czerwony'],
    ['red', 'czerwony'],
    ['pomarańczowy', 'pomaranczowy'],
    ['orange', 'pomaranczowy'],
    ['żółty', 'zolty'],
    ['zolte', 'zolty'],
    ['yellow', 'zolty'],
    ['zielony', 'zielony'],
    ['Green', 'zielony'],
    ['niebieski', 'niebieski'],
    ['blue', 'niebieski'],
    ['fioletowy', 'fioletowy'],
    ['fiolet', 'fioletowy'],
    ['purple', 'fioletowy'],
    ['violet', 'fioletowy'],
  ])('„%s” → %s', (said, id) => {
    expect(parseTrialUtterance([said], kolory)).toEqual(answer(id));
  });

  it('przy autokorekcie wygrywa ostatni kolor', () => {
    expect(parseTrialUtterance(['zielony nie niebieski'], kolory)).toEqual(answer('niebieski'));
  });

  it('bierze pierwszy wariant, który coś znaczy', () => {
    expect(parseTrialUtterance(['kapturek', 'czerwony'], kolory)).toEqual(answer('czerwony'));
    expect(parseTrialUtterance(['bluu', 'blue'], kolory)).toEqual(answer('niebieski'));
  });

  it('rozpoznaje Komendy', () => {
    expect(parseTrialUtterance(['powtórz'], kolory)).toEqual(command('repeat'));
    expect(parseTrialUtterance(['jeszcze raz'], kolory)).toEqual(command('repeat'));
    expect(parseTrialUtterance(['repeat'], kolory)).toEqual(command('repeat'));
    expect(parseTrialUtterance(['koniec'], kolory)).toEqual(command('end'));
    expect(parseTrialUtterance(['stop'], kolory)).toEqual(command('end'));
  });

  it('„tak”/„nie” w Próbie nie są Komendami', () => {
    expect(parseTrialUtterance(['tak'], kolory)).toEqual({ kind: 'unknown' });
    expect(parseTrialUtterance(['nie'], kolory)).toEqual({ kind: 'unknown' });
  });

  it('nieznane słowa i cisza to Niezrozumienie', () => {
    expect(parseTrialUtterance(['różowy'], kolory)).toEqual({ kind: 'unknown' });
    expect(parseTrialUtterance([''], kolory)).toEqual({ kind: 'unknown' });
    expect(parseTrialUtterance([], kolory)).toEqual({ kind: 'unknown' });
  });

  it('nazwa kształtu w Kolorach to Niezrozumienie', () => {
    expect(parseTrialUtterance(['kwadrat'], kolory)).toEqual({ kind: 'unknown' });
  });
});

describe('parseTrialUtterance — Kształty', () => {
  it.each([
    ['koło', 'kolo'],
    ['kółko', 'kolo'],
    ['circle', 'kolo'],
    ['kwadrat', 'kwadrat'],
    ['square', 'kwadrat'],
    ['trójkąt', 'trojkat'],
    ['triangle', 'trojkat'],
    ['gwiazda', 'gwiazda'],
    ['gwiazdka', 'gwiazda'],
    ['star', 'gwiazda'],
    ['serce', 'serce'],
    ['serduszko', 'serce'],
    ['heart', 'serce'],
    ['krzyż', 'krzyz'],
    ['krzyżyk', 'krzyz'],
    ['plus', 'krzyz'],
    ['cross', 'krzyz'],
  ])('„%s” → %s', (said, id) => {
    expect(parseTrialUtterance([said], ksztalty)).toEqual(answer(id));
  });

  it('„kolor” nie jest kołem', () => {
    expect(parseTrialUtterance(['kolor'], ksztalty)).toEqual({ kind: 'unknown' });
  });
});

describe('parseTrialUtterance — Napisy', () => {
  it.each([
    ['a', 'A'],
    ['A jak Adam', 'A'],
    ['e', 'E'],
    ['ę', 'E'],
    ['i', 'I'],
    ['o', 'O'],
    ['te', 'T'],
    ['T jak Tomek', 'T'],
    ['ka', 'K'],
    ['em', 'M'],
    ['es', 'S'],
    ['el', 'L'],
    ['pe', 'P'],
    ['tee', 'T'],
    ['kay', 'K'],
    ['pee', 'P'],
  ])('„%s” → %s', (said, id) => {
    expect(parseTrialUtterance([said], napisy)).toEqual(answer(id));
  });
});

describe('parseYesNo', () => {
  it.each([
    ['tak', 'yes'],
    ['tak, dalej', 'yes'],
    ['yes', 'yes'],
    ['okej', 'yes'],
    ['nie', 'no'],
    ['no', 'no'],
    ['koniec', 'end'],
    ['powtórz', 'repeat'],
  ])('„%s” → %s', (said, c) => {
    expect(parseYesNo([said])).toEqual(command(c));
  });

  it('„no tak” jest niejednoznaczne — dopytujemy', () => {
    expect(parseYesNo(['no tak'])).toEqual({ kind: 'unknown' });
  });

  it('nazwa koloru to Niezrozumienie', () => {
    expect(parseYesNo(['czerwony'])).toEqual({ kind: 'unknown' });
  });
});

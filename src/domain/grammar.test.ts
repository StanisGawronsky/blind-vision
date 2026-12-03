import { describe, expect, it } from 'vitest';
import { EXERCISES } from './exercises';
import { FILLERS, offlineGrammar, UNKNOWN_WORD } from './grammar';
import { parseLearningUtterance, parseTrialUtterance, parseYesNo } from './parse';

const phrasesOf = (g: string[]) => g.filter((p) => p !== UNKNOWN_WORD && !FILLERS.includes(p));
const commandsOnly = phrasesOf(offlineGrammar());

describe('słownik rozpoznawania offline', () => {
  it('zawsze ma słowo-worek na resztę mowy, żeby szum nie udawał odpowiedzi', () => {
    expect(offlineGrammar()).toContain(UNKNOWN_WORD);
    for (const ex of EXERCISES) expect(offlineGrammar(ex.id)).toContain(UNKNOWN_WORD);
  });

  it('w Próbie każdą frazę aplikacja rozumie jako Odpowiedź tego Ćwiczenia albo Komendę', () => {
    for (const ex of EXERCISES) {
      for (const p of phrasesOf(offlineGrammar(ex.id))) {
        const understood =
          parseTrialUtterance([p], ex).kind !== 'unknown' ||
          parseLearningUtterance([p], ex).kind !== 'unknown' ||
          parseYesNo([p]).kind !== 'unknown';
        expect(understood, `${ex.id}: ${p}`).toBe(true);
      }
    }
  });

  it('wypełniacze nic nie znaczą: ani Odpowiedź, ani Komenda, w żadnym miejscu Sesji', () => {
    for (const f of FILLERS) {
      for (const ex of EXERCISES) {
        expect(parseTrialUtterance([f], ex).kind, `${ex.id}: ${f}`).toBe('unknown');
        expect(parseLearningUtterance([f], ex).kind, `nauka ${ex.id}: ${f}`).toBe('unknown');
      }
      expect(parseYesNo([f]).kind, `tak/nie: ${f}`).toBe('unknown');
    }
  });

  it('bez Ćwiczenia (pytanie po Serii) są same Komendy', () => {
    for (const p of commandsOnly) expect(parseYesNo([p]).kind === 'command' || parseLearningUtterance([p], EXERCISES[0]).kind === 'command', p).toBe(true);
  });

  it('każdy Bodziec ma we własnym słowniku frazę, która daje właśnie jego', () => {
    for (const ex of EXERCISES) {
      const phrases = phrasesOf(offlineGrammar(ex.id));
      for (const s of ex.stimuli) {
        const hits = phrases.filter((p) => {
          const parsed = parseTrialUtterance([p], ex);
          return parsed.kind === 'answer' && parsed.stimulusId === s.id;
        });
        expect(hits, `${ex.id}/${s.id}`).not.toEqual([]);
      }
    }
  });

  it('ma Komendy: dalej, powtórz, koniec, tak, nie', () => {
    const commandOf = (p: string) => {
      const yesNo = parseYesNo([p]);
      if (yesNo.kind === 'command') return yesNo.command;
      const learning = parseLearningUtterance([p], EXERCISES[0]);
      return learning.kind === 'command' ? learning.command : null;
    };
    const commands = new Set(commandsOnly.map(commandOf));
    for (const c of ['next', 'repeat', 'end', 'yes', 'no']) expect(commands, c).toContain(c);
  });
});

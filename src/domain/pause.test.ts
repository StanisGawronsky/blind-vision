import { describe, expect, it } from 'vitest';
import { pausable } from './pause';
import { EndSession, type Heard, type SessionIO } from './session';

/**
 * IO, którego wywołania trwają, dopóki test ich nie skończy — jak prawdziwe mówienie, cisza
 * i nasłuch. `interrupt` kończy je od razu (nasłuch z pustym wynikiem), jak w przeglądarce.
 */
const manualIO = () => {
  const log: string[] = [];
  let pending: { kind: string; finish: (heard?: Heard) => void } | null = null;
  let clock = 0;
  let endRequested = false;
  const wait = <T>(kind: string, interrupted: T) =>
    new Promise<T>((resolve) => {
      pending = {
        kind,
        finish: (value) => {
          pending = null;
          resolve((value ?? interrupted) as T);
        },
      };
    });
  const consumeEnd = () => {
    const was = endRequested;
    endRequested = false;
    return was;
  };
  const io: SessionIO = {
    show: () => {},
    say: async (text) => {
      if (consumeEnd()) throw new EndSession();
      log.push(`say: ${text}`);
      await wait('say', undefined);
    },
    cue: async (c) => void log.push(`cue: ${c}`),
    pause: async (ms) => {
      if (consumeEnd()) throw new EndSession();
      log.push(`pause: ${ms}`);
      await wait('pause', undefined);
    },
    listen: async () => {
      if (consumeEnd()) return ['koniec'];
      log.push('listen');
      return wait<Heard>('listen', []);
    },
  };
  const { io: wrapped, control } = pausable(io, { interrupt: () => pending?.finish(), now: () => clock });
  return {
    io: wrapped,
    control,
    log,
    /** Kończy bieżące wywołanie normalnie (nasłuch: z tą odpowiedzią). */
    finish: (heard?: Heard) => pending!.finish(heard),
    pendingKind: () => (pending as { kind: string } | null)?.kind ?? null,
    advance: (ms: number) => void (clock += ms),
    requestEnd: () => void (endRequested = true),
  };
};

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Pauza', () => {
  it('przerwane zdanie pada jeszcze raz po wznowieniu, a do tego czasu nic się nie dzieje', async () => {
    const t = manualIO();
    const done = t.io.say('Rozluźnij czoło.').then(() => t.io.cue('ready'));
    await tick();
    t.control.pause();
    await tick();
    expect(t.control.paused).toBe(true);
    expect(t.pendingKind()).toBe(null); // mówienie przerwane, nic nowego nie ruszyło
    t.control.resume();
    await tick();
    t.finish();
    await done;
    expect(t.log).toEqual(['say: Rozluźnij czoło.', 'say: Rozluźnij czoło.', 'cue: ready']);
  });

  it('w ciszy: po wznowieniu ostatnie polecenie jeszcze raz i tylko reszta ciszy', async () => {
    const t = manualIO();
    const done = (async () => {
      await t.io.say('Poruszaj dłonią bardzo powoli.');
      await t.io.pause(40_000);
    })();
    await tick();
    t.finish();
    await tick();
    t.advance(30_000);
    t.control.pause();
    await tick();
    t.advance(120_000); // długa pauza nie liczy się do ciszy
    t.control.resume();
    await tick();
    t.finish(); // powtórzone polecenie
    await tick();
    t.finish(); // reszta ciszy
    await done;
    expect(t.log).toEqual([
      'say: Poruszaj dłonią bardzo powoli.',
      'pause: 40000',
      'say: Poruszaj dłonią bardzo powoli.',
      'pause: 10000',
    ]);
  });

  it('w nasłuchu: przerwany nasłuch się nie liczy, po wznowieniu pytanie i nasłuch od nowa', async () => {
    const t = manualIO();
    const answer = (async () => {
      await t.io.say('Kolor gotowy.');
      return t.io.listen('kolory');
    })();
    await tick();
    t.finish();
    await tick();
    t.control.pause();
    await tick();
    t.control.resume();
    await tick();
    t.finish(); // „Kolor gotowy.” jeszcze raz
    await tick();
    expect(t.pendingKind()).toBe('listen');
    t.finish(['zielony']);
    expect(await answer).toEqual(['zielony']);
    expect(t.log).toEqual(['say: Kolor gotowy.', 'listen', 'say: Kolor gotowy.', 'listen']);
  });

  it('wywołania w czasie pauzy czekają na wznowienie', async () => {
    const t = manualIO();
    t.control.pause();
    let said = false;
    const done = t.io.say('Etap pierwszy z pięciu:').then(() => (said = true));
    await tick();
    expect(t.log).toEqual([]);
    t.control.resume();
    await tick();
    t.finish();
    await done;
    expect(said).toBe(true);
    expect(t.log).toEqual(['say: Etap pierwszy z pięciu:']);
  });

  it('pauza i wznowienie drugi raz z rzędu nic nie psują', async () => {
    const t = manualIO();
    const done = t.io.say('Weź powolny wdech nosem.');
    await tick();
    t.control.pause();
    t.control.pause();
    t.control.resume();
    t.control.resume();
    await tick();
    t.finish();
    await done;
    expect(t.log).toEqual(['say: Weź powolny wdech nosem.', 'say: Weź powolny wdech nosem.']);
  });

  it('zakończenie z pauzy: bez powtórki, Sesja dostaje koniec', async () => {
    const t = manualIO();
    const silence = (async () => {
      await t.io.say('Opuść dłonie.');
      await t.io.pause(15_000);
    })();
    await tick();
    t.finish();
    await tick();
    t.control.pause();
    await tick();
    t.requestEnd();
    t.control.resume({ recap: false });
    await expect(silence).rejects.toBeInstanceOf(EndSession);
    expect(t.log).toEqual(['say: Opuść dłonie.', 'pause: 15000']);

    const t2 = manualIO();
    const heard = (async () => {
      await t2.io.say('Jeszcze jedna seria?');
      return t2.io.listen();
    })();
    await tick();
    t2.finish();
    await tick();
    t2.control.pause();
    await tick();
    t2.requestEnd();
    t2.control.resume({ recap: false });
    expect(await heard).toEqual(['koniec']);
  });
});

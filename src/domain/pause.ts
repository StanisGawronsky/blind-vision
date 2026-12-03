// Pauza: Ćwiczący zatrzymuje Sesję w dowolnej chwili i wznawia ją w tym samym miejscu.
// Nakładka na SessionIO — przebieg Sesji (Protokół, Serie, Wyciszenie) nic o pauzie nie wie:
// jego bieżące wywołanie IO po prostu trwa dłużej.
import type { Cue, Heard, SessionIO } from './session';

export interface PauseControl {
  readonly paused: boolean;
  /** Zatrzymuje Sesję: przerywa mówienie, ciszę i nasłuch; kolejne wywołania IO czekają. */
  pause(): void;
  /**
   * Wznawia. Przerwane zdanie pada jeszcze raz; w ciszy i w nasłuchu najpierw ostatnie
   * polecenie lektora (po przerwie łatwo zapomnieć, co się robiło), potem reszta ciszy albo
   * nasłuch od nowa. `recap: false` — bez powtórki (zakończenie Sesji z pauzy).
   */
  resume(options?: { recap?: boolean }): void;
}

export interface PausableOptions {
  /** Przerywa to, co IO właśnie robi (mówienie, ciszę, nasłuch) — bez kończenia Sesji. */
  interrupt: () => void;
  now?: () => number;
}

export const pausable = (
  io: SessionIO,
  { interrupt, now = () => Date.now() }: PausableOptions,
): { io: SessionIO; control: PauseControl } => {
  let paused = false;
  /** Rośnie przy każdej pauzie — po nim wywołanie IO poznaje, że mu przerwano. */
  let epoch = 0;
  let wake: (() => void) | null = null;
  let resumed: Promise<void> = Promise.resolve();
  /** Ostatnie wypowiedziane polecenie i czy powtórzyć je przed dalszym ciągiem. */
  let lastSaid: string | null = null;
  let recapPending = false;

  const gate = async () => {
    while (paused) await resumed;
  };

  /** Mówi; przerwane pauzą — mówi jeszcze raz po wznowieniu. */
  const say = async (text: string): Promise<void> => {
    for (;;) {
      await gate();
      const mine = epoch;
      await io.say(text);
      if (mine === epoch) {
        lastSaid = text;
        recapPending = false;
        return;
      }
    }
  };

  const recap = async () => {
    if (recapPending && lastSaid) await say(lastSaid);
    recapPending = false;
  };

  const control: PauseControl = {
    get paused() {
      return paused;
    },
    pause() {
      if (paused) return;
      paused = true;
      epoch++;
      recapPending = true;
      resumed = new Promise((r) => (wake = r));
      interrupt();
    },
    resume({ recap: withRecap = true } = {}) {
      if (!paused) return;
      paused = false;
      if (!withRecap) recapPending = false;
      wake?.();
      wake = null;
    },
  };

  return {
    control,
    io: {
      show: (stimulus) => io.show(stimulus),
      say,
      cue: async (cue: Cue) => {
        await gate();
        await io.cue(cue);
      },
      pause: async (ms: number) => {
        let left = ms;
        while (left > 0) {
          await gate();
          await recap();
          const mine = epoch;
          const started = now();
          await io.pause(left);
          if (mine === epoch) return;
          left -= now() - started;
        }
      },
      listen: async (exercise): Promise<Heard> => {
        for (;;) {
          await gate();
          await recap();
          const mine = epoch;
          const heard = await io.listen(exercise);
          if (mine === epoch) return heard;
        }
      },
    },
  };
};

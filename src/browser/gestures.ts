// Gesty zamiast Komend: stuknięcie w ekran albo spacja.
// Jedno = „tap”, dwa szybko = „double”, przytrzymanie = „hold”.
import type { Gesture } from '../domain/session';

/** Ile trwa przytrzymanie, po którym gest to „hold”. */
export const HOLD_MS = 800;
/** Ile czekamy po puszczeniu na drugie stuknięcie, zanim zgłosimy „tap”. */
export const DOUBLE_MS = 350;

/** Zamienia sekwencję naciśnięć (down/up) w Gesty. Bez DOM — łatwo testować. */
export const gestureRecognizer = (onGesture: (g: Gesture) => void) => {
  let pressed = false;
  let taps = 0; // puszczone krótkie stuknięcia w bieżącym geście
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let tapTimer: ReturnType<typeof setTimeout> | undefined;
  let held = false; // „hold” już zgłoszony — ignorujemy resztę naciśnięcia

  const reset = () => {
    clearTimeout(holdTimer);
    clearTimeout(tapTimer);
    pressed = false;
    held = false;
    taps = 0;
  };

  const down = () => {
    if (pressed) return; // autorepeat spacji
    pressed = true;
    clearTimeout(tapTimer);
    holdTimer = setTimeout(() => {
      held = true;
      taps = 0;
      onGesture('hold');
    }, HOLD_MS);
  };

  const up = () => {
    if (!pressed) return;
    pressed = false;
    clearTimeout(holdTimer);
    if (held) {
      held = false;
      return;
    }
    taps++;
    if (taps >= 2) {
      taps = 0;
      onGesture('double');
      return;
    }
    tapTimer = setTimeout(() => {
      taps = 0;
      onGesture('tap');
    }, DOUBLE_MS);
  };

  return { down, up, reset };
};

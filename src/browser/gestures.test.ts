import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Gesture } from '../domain/session';
import { DOUBLE_MS, HOLD_MS, gestureRecognizer } from './gestures';

describe('gestureRecognizer', () => {
  let seen: Gesture[];
  let g: ReturnType<typeof gestureRecognizer>;
  const press = (ms = 80) => {
    g.down();
    vi.advanceTimersByTime(ms);
    g.up();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    seen = [];
    g = gestureRecognizer((x) => seen.push(x));
  });
  afterEach(() => vi.useRealTimers());

  it('pojedyncze stuknięcie zgłasza „tap” dopiero po oknie na drugie', () => {
    press();
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(DOUBLE_MS);
    expect(seen).toEqual(['tap']);
  });

  it('dwa szybkie stuknięcia to „double”, bez „tap”', () => {
    press();
    vi.advanceTimersByTime(DOUBLE_MS - 100);
    press();
    vi.advanceTimersByTime(DOUBLE_MS * 2);
    expect(seen).toEqual(['double']);
  });

  it('dwa wolne stuknięcia to dwa „tap”', () => {
    press();
    vi.advanceTimersByTime(DOUBLE_MS + 50);
    press();
    vi.advanceTimersByTime(DOUBLE_MS);
    expect(seen).toEqual(['tap', 'tap']);
  });

  it('przytrzymanie zgłasza „hold” od razu po progu, jeszcze przed puszczeniem', () => {
    g.down();
    vi.advanceTimersByTime(HOLD_MS);
    expect(seen).toEqual(['hold']);
    vi.advanceTimersByTime(2000);
    g.up();
    vi.advanceTimersByTime(DOUBLE_MS * 2);
    expect(seen).toEqual(['hold']);
  });

  it('stuknięcie, a potem przytrzymanie, to samo „hold”', () => {
    press();
    vi.advanceTimersByTime(100);
    g.down();
    vi.advanceTimersByTime(HOLD_MS);
    g.up();
    vi.advanceTimersByTime(DOUBLE_MS * 2);
    expect(seen).toEqual(['hold']);
  });

  it('powtórzone „down” bez „up” (autorepeat spacji) niczego nie psuje', () => {
    g.down();
    g.down();
    g.down();
    vi.advanceTimersByTime(50);
    g.up();
    vi.advanceTimersByTime(DOUBLE_MS);
    expect(seen).toEqual(['tap']);
  });

  it('reset porzuca rozpoczęty gest', () => {
    press();
    g.reset();
    vi.advanceTimersByTime(DOUBLE_MS * 2);
    expect(seen).toEqual([]);
  });
});

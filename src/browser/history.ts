import type { CalmResult } from '../domain/calm';
import type { SeriesResult } from '../domain/session';

const KEY = 'blind-vision.history.v1';
const CALM_KEY = 'blind-vision.calm.v1';

const load = <T>(key: string): T[] => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
};

const append = <T>(key: string, item: T): void => {
  localStorage.setItem(key, JSON.stringify([...load<T>(key), item]));
};

export const loadHistory = (): SeriesResult[] => load<SeriesResult>(KEY);
export const saveSeries = (series: SeriesResult): void => append(KEY, series);

/** Wyciszenia (pełne i krótkie) — osobno od Serii, bo nie mają Prób. */
export const loadCalm = (): CalmResult[] => load<CalmResult>(CALM_KEY);
export const saveCalm = (calm: CalmResult): void => append(CALM_KEY, calm);

export const clearHistory = (): void => {
  localStorage.removeItem(KEY);
  localStorage.removeItem(CALM_KEY);
};

import type { SeriesResult } from '../domain/session';

const KEY = 'blind-vision.history.v1';

export const loadHistory = (): SeriesResult[] => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SeriesResult[]) : [];
  } catch {
    return [];
  }
};

export const saveSeries = (series: SeriesResult): void => {
  const all = loadHistory();
  all.push(series);
  localStorage.setItem(KEY, JSON.stringify(all));
};

export const clearHistory = (): void => localStorage.removeItem(KEY);

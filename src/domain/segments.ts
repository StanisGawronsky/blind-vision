/**
 * Dzieli wypowiedź Sesji na odcinki, z których każdy ma osobne nagranie:
 * po kropce, pytajniku, wykrzykniku i dwukropku.
 */
export const splitSegments = (text: string): string[] =>
  text
    .split(/(?<=[.?!:])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

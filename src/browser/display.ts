import type { ShapeKind, Stimulus } from '../domain/exercises';

const starPoints = (): string => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 44 : 18;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(53 + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
};

const SHAPES: Record<ShapeKind, string> = {
  kolo: '<circle cx="50" cy="50" r="40"/>',
  kwadrat: '<rect x="13" y="13" width="74" height="74"/>',
  trojkat: '<polygon points="50,8 93,86 7,86"/>',
  gwiazda: `<polygon points="${starPoints()}"/>`,
  serce:
    '<path d="M50 88 C 22 66, 6 50, 10 32 C 14 14, 38 10, 50 28 C 62 10, 86 14, 90 32 C 94 50, 78 66, 50 88 Z"/>',
  krzyz: '<polygon points="38,10 62,10 62,38 90,38 90,62 62,62 62,90 38,90 38,62 10,62 10,38 38,38"/>',
};

/** Kształt jako SVG (biały na przezroczystym). */
export const shapeSvg = (shape: ShapeKind, className: string): string =>
  `<svg class="${className}" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${SHAPES[shape]}</svg>`;

/**
 * Wyświetla Bodziec na całym ekranie (na czarnym tle). Bez Bodźca (null) plansza jest
 * przezroczysta — spod niej widać ambientowe tło sesji.
 */
export const renderStimulus = (stage: HTMLElement, stimulus: Stimulus | null): void => {
  stage.innerHTML = '';
  stage.style.background = stimulus ? '#000' : 'transparent';
  if (!stimulus) return;
  const v = stimulus.visual;
  if (v.kind === 'color') {
    stage.style.background = v.css;
  } else if (v.kind === 'shape') {
    stage.innerHTML = shapeSvg(v.shape, 'shape');
  } else {
    const el = document.createElement('div');
    el.className = 'letter';
    el.textContent = v.char;
    stage.append(el);
  }
};

// Efekty za kursorem: refleks światła na metalu i źrenica oka-przycisku, która patrzy na kursor.

export const initPointerEffects = (): void => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let x = innerWidth / 2;
  let y = innerHeight / 3;
  let frame = 0;

  const apply = () => {
    frame = 0;
    for (const el of document.querySelectorAll<HTMLElement>('.metal')) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
      el.style.setProperty('--mx', `${x - r.left}px`);
      el.style.setProperty('--my', `${y - r.top}px`);
    }
    const iris = document.querySelector<HTMLElement>('.iris');
    if (iris && !iris.classList.contains('closing')) {
      const r = iris.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy) || 1;
      // źrenica zbliża się do krawędzi tęczówki tym bardziej, im dalej jest kursor
      const reach = r.width * 0.13 * Math.min(1, dist / (r.width * 1.6));
      iris.style.setProperty('--px', `${(dx / dist) * reach}px`);
      iris.style.setProperty('--py', `${(dy / dist) * reach}px`);
    }
  };

  addEventListener(
    'pointermove',
    (e) => {
      x = e.clientX;
      y = e.clientY;
      frame ||= requestAnimationFrame(apply);
    },
    { passive: true },
  );
  addEventListener('scroll', () => (frame ||= requestAnimationFrame(apply)), { passive: true });
  apply();
};

// Rytuał przed Sesją: świecący pierścień z odliczaniem — czas na założenie opaski.
// Spacja/Enter: zaczynamy od razu. Esc albo wyjście z pełnego ekranu: anulujemy.

export interface RitualHooks {
  speak: () => Promise<void>;
  tick: (last: boolean) => void;
}

export const runRitual = (el: HTMLElement, seconds: number, hooks: RitualHooks): Promise<'go' | 'cancel'> =>
  new Promise((resolve) => {
    const count = el.querySelector<HTMLElement>('.ritual-count')!;
    el.style.setProperty('--dur', `${seconds}s`);
    el.hidden = false;
    // restart animacji pierścienia
    el.classList.remove('running');
    void el.offsetWidth;
    el.classList.add('running');

    let left = seconds;
    let done = false;
    const finish = (outcome: 'go' | 'cancel') => {
      if (done) return;
      done = true;
      clearInterval(timer);
      removeEventListener('keydown', onKey, true);
      document.removeEventListener('fullscreenchange', onFullscreen);
      el.classList.remove('running');
      el.classList.add(outcome === 'go' ? 'launch' : 'abort');
      setTimeout(() => {
        el.hidden = true;
        el.classList.remove('launch', 'abort');
        resolve(outcome);
      }, outcome === 'go' ? 650 : 250);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish('cancel');
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        finish('go');
      }
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) finish('cancel');
    };

    count.textContent = String(left);
    void hooks.speak();
    const timer = setInterval(() => {
      left--;
      if (left <= 0) return finish('go');
      count.textContent = String(left);
      count.classList.remove('bump');
      void count.offsetWidth;
      count.classList.add('bump');
      hooks.tick(left === 1);
    }, 1000);
    addEventListener('keydown', onKey, true);
    document.addEventListener('fullscreenchange', onFullscreen);
  });

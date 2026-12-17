const button = document.querySelector<HTMLButtonElement>('.back-to-top');

if (button) {
  let frame = 0;

  const update = () => {
    frame = 0;
    button.hidden = !(window.scrollY > window.innerHeight * 1.5);
  };

  const scheduleUpdate = () => {
    if (frame !== 0) return;
    frame = requestAnimationFrame(update);
  };

  update();
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);

  button.addEventListener('click', () => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
    document.getElementById('titulo-principal')?.focus({ preventScroll: true });
  });
}

// Sincroniza --header-height con la altura REAL del header renderizado.
// El token de tokens.css es solo el punto de partida (pre-JS): el nombre del negocio
// puede envolver a dos líneas en viewports angostos y desalinear el stack sticky —
// la barra del índice se acopla al valor estático y su mitad superior queda tapada
// por el header real. La altura medida manda; `top` y `scroll-margin-top` la consumen.
export function observeHeaderHeight(): void {
  const header = document.querySelector('.header');
  if (!header) return;
  const root = document.documentElement;
  const apply = (): void => {
    root.style.setProperty('--header-height', `${header.getBoundingClientRect().height}px`);
  };
  apply();
  const observer = new ResizeObserver(apply);
  observer.observe(header);
}

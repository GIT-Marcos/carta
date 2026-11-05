// Contrato: opera sobre el elemento #status del sitio.
export function setStatus(message: string): void {
  const el = document.getElementById('status');
  if (el) {
    el.classList.remove('visually-hidden');
    el.textContent = message;
    el.hidden = false;
  }
}

export function clearStatus(): void {
  const el = document.getElementById('status');
  if (el) {
    el.textContent = '';
    el.hidden = true;
  }
}

// Modo solo-locutores: el anuncio queda para lectores de pantalla (role=status)
// sin ocupar viewport mientras el skeleton lo representa visualmente. Cualquier
// setStatus posterior restaura la visibilidad por defecto.
export function setStatusVisuallyHidden(hidden: boolean): void {
  const el = document.getElementById('status');
  if (el) el.classList.toggle('visually-hidden', hidden);
}

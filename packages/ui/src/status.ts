// Contrato: opera sobre el elemento #status del sitio.
export function setStatus(message: string): void {
  const el = document.getElementById('status');
  if (el) {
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

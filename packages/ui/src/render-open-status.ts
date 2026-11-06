// Badge informativo de estado (brief: variante A). El slot #store-status nace
// hidden del SSG; esta función lo llena con datos de business_hours ya
// cargados — nunca antes. Sin horarios publicados: no muestra nada (igual
// que el footer no publica la sección). El texto es la señal accesible; el
// color (tokens) solo acompaña. No interactivo: sin foco.
import { DAY_LABELS, openStatus } from '@carta/core';
import type { BusinessHour } from '@carta/core';
import { normalizeTime } from './render-hours';

export function renderOpenStatus(hours: readonly BusinessHour[], now: Date): void {
  const badge = document.getElementById('store-status');
  if (!badge) return;

  const status = openStatus(hours, now);
  if (status.state === 'open') {
    badge.className = 'header__status header__status--open';
    badge.textContent = 'Abierto';
    badge.hidden = false;
    return;
  }
  const opening = status.nextOpening;
  if (opening === null) return; // closed sin próxima apertura: sin badge (igual que el footer)
  // daysUntil === 0: turno futuro de hoy. 7: mismo día calendario, semana próxima.
  const when = opening.daysUntil === 0 ? 'hoy' : DAY_LABELS[opening.day];
  badge.className = 'header__status header__status--closed';
  badge.textContent = `Cerrado · Abre ${when} ${normalizeTime(opening.time)}`;
  badge.hidden = false;
}

// Estado de apertura derivado de business_hours. Semántica según el comentario
// de la tabla en la migración init: day_of_week es el día de inicio del turno;
// closes_at < opens_at cruza medianoche; la DB garantiza opens_at <> closes_at
// (business_hours_time_check). El turno es un intervalo semiabierto
// [opens_at, closes_at). Sin timezone del negocio (variante B fuera de
// alcance): la hora la aporta el Date inyectado; puro y sin reloj global.
import type { BusinessHour } from './types.ts';

export type OpenStatusKind = 'open' | 'closed';

export interface NextOpening {
  day: number; // 0..6, convención Date.getDay(): día calendario donde arranca el turno
  time: string; // opens_at crudo del turno elegido ('HH:MM:SS', formato PostgREST)
  daysUntil: number; // 0..7: días hasta la ocurrencia; 0 = turno futuro de hoy,
  // 7 = mismo día calendario pero la semana próxima detrás del reloj
}

export interface OpenStatus {
  state: OpenStatusKind;
  // null cuando state === 'open', o cuando ningún turno tiene próxima apertura
  // (horario vacío / sin filas): el render lo interpreta como "sin badge".
  nextOpening: NextOpening | null;
}

interface Slot {
  day: number; // día calendario (Date.getDay()) de esta parte del turno
  start: number; // minuto de inicio, inclusive
  end: number; // minuto de fin, exclusive (1440 permitido en la parte previa al cruce)
}

const MINUTES_PER_DAY = 1440;

function toMinutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

// Una fila son 0, 1 o 2 partes diarias: el cruce genera cola en el día siguiente.
function slotsOf(hours: readonly BusinessHour[]): Slot[] {
  const slots: Slot[] = [];
  for (const row of hours) {
    const start = toMinutes(row.opens_at);
    const end = toMinutes(row.closes_at);
    if (end >= start) {
      slots.push({ day: row.day_of_week, start, end });
    } else {
      slots.push({ day: row.day_of_week, start, end: MINUTES_PER_DAY });
      slots.push({ day: (row.day_of_week + 1) % 7, start: 0, end });
    }
  }
  return slots;
}

export function openStatus(
  hours: readonly BusinessHour[],
  date: Date,
): OpenStatus {
  const day = date.getDay();
  const minute = date.getHours() * 60 + date.getMinutes();

  const inside = slotsOf(hours).some(
    (slot) => slot.day === day && minute >= slot.start && minute < slot.end,
  );
  if (inside) return { state: 'open', nextOpening: null };

  // Próxima apertura: ocurrencia mínima de cada turno. Un turno del día de
  // hoy ya iniciado (o vencido) reaparece el mismo día de la semana siguiente
  // (review focus: la próxima apertura tras la cola es el día d de la semana
  // siguiente); pierde contra cualquier apertura futura más cercana. Ese caso
  // cae con daysUntil === 7 (no 0): le indica al render que "hoy" es falso.
  let best: BusinessHour | null = null;
  let bestOccurrence = Number.POSITIVE_INFINITY;
  for (const row of hours) {
    const delta = (row.day_of_week - day + 7) % 7;
    const opens = toMinutes(row.opens_at);
    const occurrence =
      delta === 0 && opens <= minute
        ? opens + 7 * MINUTES_PER_DAY
        : delta * MINUTES_PER_DAY + opens;
    if (occurrence < bestOccurrence) {
      bestOccurrence = occurrence;
      best = row;
    }
  }
  if (best === null) return { state: 'closed', nextOpening: null };
  const daysUntil = Math.floor(bestOccurrence / MINUTES_PER_DAY);
  return {
    state: 'closed',
    nextOpening: { day: (day + daysUntil) % 7, time: best.opens_at, daysUntil },
  };
}

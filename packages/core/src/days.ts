// Convención JS Date.getDay(): 0=domingo … 6=sábado (docs/arquitectura.md §10).
export const DAY_LABELS: string[] = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

// Orden de exhibición: lunes a domingo; el storage usa 0=domingo.
export const DAY_DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function daysSummary(days: readonly number[]): string {
  if (!days || days.length === 0) return 'Todos los días';
  return [...days]
    .sort((a, b) => a - b)
    .map((day) => DAY_LABELS[day] ?? String(day))
    .join(', ');
}

export function isAvailableToday(days: readonly number[], date: Date = new Date()): boolean {
  if (!days || days.length === 0) return true;
  return days.includes(date.getDay());
}
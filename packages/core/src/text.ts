// Única regla de normalización de texto para búsquedas (NFD + lowercase).
export function normalizeSearchText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

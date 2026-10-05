export function formatPrice(value: number | string): string {
  const amount = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(amount)) return '';
  const formatted = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(amount);
  return `$${formatted}`;
}
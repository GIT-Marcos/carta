export function formatPrice(value: number | string): string {
  const amount = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(amount)) return '';
  // El corte entero/fracción se decide en centavos, no en el float: los totales
  // del carrito suman floats y un monto matemáticamente entero puede computar
  // como 2501.0000000002 (amount % 1 sería distinto de 0 y haría un ",00").
  const cents = Math.round(amount * 100);
  if (cents % 100 === 0) {
    return `$${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(cents / 100)}`;
  }
  return `$${new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100)}`;
}
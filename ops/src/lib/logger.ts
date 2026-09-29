export function info(message: string): void {
  console.log(message);
}

export function success(message: string): void {
  console.log(`✓ ${message}`);
}

export function warn(message: string): void {
  console.log(`⚠ ${message}`);
}

export function error(message: string): void {
  console.error(`✗ ${message}`);
}

export function table(headers: string[], rows: string[][]): void {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)),
  );
  const formatRow = (cells: string[]) =>
    cells.map((c, i) => c.padEnd(widths[i])).join('  ');
  info(formatRow(headers));
  info(widths.map((w) => '-'.repeat(w)).join('  '));
  for (const row of rows) info(formatRow(row));
}
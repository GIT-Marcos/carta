// Negocio del sitio: constante de build (ADR 0006).
// El negocio ficticio de demostración es `negocio-demo`.
export const site = {
  businessSlug: 'negocio-demo',
  description:
    'Platos caseros, bebidas y promociones. Pedís por WhatsApp y retirás en el local.',
  payments: ['Efectivo', 'Tarjeta de débito y crédito', 'Transferencia'],
} as const;

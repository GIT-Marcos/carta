// Negocio del sitio: constante de build (ADR 0006).
// El negocio ficticio de demostración es `negocio-demo`.
export const site = {
  businessSlug: 'negocio-demo',
  // URL pública del sitio: mantener sincronizado con `site` en astro.config.mjs
  // (el valor que importa en runtime es el horneado en el build).
  url: 'https://rapicarta-demo.pages.dev',
  titleSuffix: 'Carta digital',
  description:
    'Platos caseros, bebidas y promociones. Pedís por WhatsApp y retirás en el local.',
  payments: ['Efectivo', 'Tarjeta de débito y crédito', 'Transferencia'],
} as const;

// Límites ratificados (brief 2026-11-04-admin-input-validation §4) espejo de
// supabase/migrations/20260925173317_init.sql. Única fuente de los rangos del panel.

// numeric(10,2) admite hasta 99.999.999,99; el negocio ratifica 99.999.999 como tope de precios.
export const MAX_PRICE = 99999999;        // presentations.price (entero), promotions.price
export const MAX_QUANTITY = 9999;         // promotion_items.quantity (integer > 0)
export const MAX_SELECT = 999;            // option_groups.min_select / max_select (integer)
export const MIN_PRICE_DELTA = -9999.99;  // options.price_delta; subrango legítimo del CHECK (>= -9.999.999,99)
export const MAX_PRICE_DELTA = 99999.99;  // options.price_delta
export const TEXT_MAXLENGTH = 200;        // espejo DB name <= 200 (brief paralelo 2026-11-04-db-text-length-checks)
export const TEXTAREA_MAXLENGTH = 2000;   // espejo DB description <= 2000 (brief paralelo)
export const ADDRESS_MAXLENGTH = 300;     // espejo DB businesses.address <= 300 (init.sql :36)
export const LOCALITY_MAXLENGTH = 140;    // espejo DB businesses.locality <= 140 (init.sql :37)

// Recargo de envío fijo por orden (brief §4). El fee vive en businesses;
// el modo de entrega es estado de memoria y muere en el mensaje.
import type { ResolvedLine } from './cart.ts';
import { totalOf } from './cart.ts';

export type DeliveryMode = 'delivery' | 'pickup';

export interface DeliveryFeeSource {
  delivery_fee_enabled: boolean;
  delivery_fee: number | null;
}

export const DELIVERY_OPTION_LABEL = 'Entrega a domicilio';
export const PICKUP_OPTION_LABEL = 'Retiro en local';
export const DELIVERY_FEE_LABEL = 'Envío a domicilio';

export function deliveryFeeOf(source: DeliveryFeeSource): number | null {
  if (!source.delivery_fee_enabled || source.delivery_fee == null) return null;
  const fee = Number(source.delivery_fee);
  return Number.isFinite(fee) ? Math.max(fee, 0) : null;
}

export function totalWithDelivery(
  lines: ResolvedLine[],
  mode: DeliveryMode,
  source: DeliveryFeeSource,
): number {
  const base = totalOf(lines);
  return mode === 'delivery' ? base + (deliveryFeeOf(source) ?? 0) : base;
}

import { classifyBaseError } from '@pedidos/core';
import type { BaseErrorKind } from '@pedidos/core';

export type AppErrorContext =
  | 'product-save'
  | 'presentation-save'
  | 'product-delete'
  | 'presentation-delete'
  | 'generic';

export type AppErrorKind =
  | BaseErrorKind
  | 'conflict'
  | 'in-use'
  | 'invalid-state'
  | 'not-found'
  | 'duplicate-product-name'
  | 'duplicate-presentation-name'
  | 'product-in-promotion'
  | 'presentation-in-promotion'
  | 'inactive-not-available';

export interface AppError {
  kind: AppErrorKind;
  code: string | null;
  cause: unknown;
}

const CONSTRAINTS = {
  productName: 'products_business_name_key',
  presentationName: 'variants_business_product_name_key',
  promotionItem: 'promotion_items_variant_fk',
  productState: 'products_state_check',
  presentationState: 'variants_state_check',
} as const;

const MESSAGES: Record<
  Exclude<AppErrorKind, 'product-in-promotion' | 'presentation-in-promotion'>,
  string
> = {
  session: 'Tu sesión venció. Volvé a iniciar sesión.',
  permission: 'No tenés permisos para esa acción.',
  network: 'No pudimos conectarnos. Revisá tu conexión y reintentá.',
  unknown: 'No pudimos completar la operación. Reintentá.',
  conflict: 'Ya existe un registro con esos datos.',
  'in-use': 'No se puede completar: el registro está en uso.',
  'invalid-state': 'El estado actual no permite esa acción.',
  'not-found': 'No encontramos el registro. Recargá la página.',
  'duplicate-product-name': 'Ya existe un producto con ese nombre.',
  'duplicate-presentation-name': 'Ya existe una presentación con ese nombre en este producto.',
  'inactive-not-available': 'Un producto o presentación inactiva no puede marcarse como disponible.',
};

function textOf(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    return typeof message === 'string' ? message : '';
  }
  return '';
}

export function classifyError(error: unknown, context: AppErrorContext = 'generic'): AppError {
  const base = classifyBaseError(error);
  if (base.kind !== 'unknown') return base;

  const text =
    base.code === '23505' || base.code === '23503' || base.code === '23514'
      ? textOf(error)
      : '';

  if (base.code === '23505') {
    if (text.includes(CONSTRAINTS.productName)) {
      return { ...base, kind: 'duplicate-product-name' };
    }
    if (text.includes(CONSTRAINTS.presentationName)) {
      return { ...base, kind: 'duplicate-presentation-name' };
    }
    return { ...base, kind: 'conflict' };
  }

  if (base.code === '23503') {
    if (text.includes(CONSTRAINTS.promotionItem)) {
      if (context === 'product-save' || context === 'product-delete') {
        return { ...base, kind: 'product-in-promotion' };
      }
      if (context === 'presentation-save' || context === 'presentation-delete') {
        return { ...base, kind: 'presentation-in-promotion' };
      }
    }
    return { ...base, kind: 'in-use' };
  }

  if (base.code === '23514') {
    if (text.includes(CONSTRAINTS.productState) || text.includes(CONSTRAINTS.presentationState)) {
      return { ...base, kind: 'inactive-not-available' };
    }
    return { ...base, kind: 'invalid-state' };
  }

  if (base.code === 'PGRST116') return { ...base, kind: 'not-found' };

  return base;
}

function messageFor(kind: AppErrorKind, context: AppErrorContext): string {
  if (kind === 'product-in-promotion') {
    const action = context === 'product-delete' ? 'borrar' : 'guardar';
    return `No se puede ${action} el producto: una de sus presentaciones está incluida en una promoción. Quitala de la promoción y volvé a intentar.`;
  }
  if (kind === 'presentation-in-promotion') {
    const action = context === 'presentation-delete' ? 'borrar' : 'guardar';
    return `No se puede ${action} la presentación: está incluida en una promoción. Quitala de la promoción y volvé a intentar.`;
  }
  return MESSAGES[kind];
}

export function formatError(error: unknown, context: AppErrorContext = 'generic'): string {
  const classified = classifyError(error, context);
  const message = messageFor(classified.kind, context);
  if (classified.kind === 'unknown' && classified.code) {
    return `${message} (${classified.code})`;
  }
  return message;
}

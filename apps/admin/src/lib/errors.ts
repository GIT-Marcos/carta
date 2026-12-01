import { classifyBaseError } from '@carta/core';
import type { BaseErrorKind } from '@carta/core';

export type AppErrorContext =
  | 'product-save'
  | 'presentation-save'
  | 'product-delete'
  | 'presentation-delete'
  | 'promotion-save'
  | 'prices-bulk'
  | 'option-save'
  | 'option-group-save'
  | 'category-reorder'
  | 'product-reorder'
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
  | 'inactive-not-available'
  | 'promotion-save'
  | 'prices-bulk'
  | 'invalid-value'
  | 'category-reorder'
  | 'product-reorder'
  | 'domain';

export interface AppError {
  kind: AppErrorKind;
  code: string | null;
  cause: unknown;
  /** Nombre del CHECK violado; presente solo cuando kind === 'invalid-value' por constraint. */
  constraint?: string;
}

const CONSTRAINTS = {
  productName: 'products_business_name_key',
  presentationName: 'presentations_business_product_name_key',
  promotionItem: 'promotion_items_presentation_fk',
  productState: 'products_state_check',
  presentationState: 'presentations_state_check',
  optionsPrice: 'options_price_check',
  businessWhatsapp: 'businesses_whatsapp_check',
  businessInstagram: 'businesses_instagram_check',
  businessAddress: 'businesses_address_check',
  businessLocality: 'businesses_locality_check',
  businessDeliveryFee: 'businesses_delivery_fee_check',
  businessDeliveryFeeRequired: 'businesses_delivery_fee_required_check',
} as const;

const MESSAGES: Record<
  Exclude<
    AppErrorKind,
    'product-in-promotion' | 'presentation-in-promotion' | 'invalid-value'
  >,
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
    'inactive-not-available': 'Un producto o una presentación ocultos no pueden marcarse como disponibles.',
  'promotion-save':
    'No se pudo guardar la promoción. Revisá las presentaciones y cantidades; si el problema sigue, recargá la página.',
  'prices-bulk': 'No se pudieron aplicar los precios. Algunas presentaciones cambiaron o no son accesibles; recargá la página y volvé a intentar.',
  'category-reorder': 'No se pudo reordenar la categoría. Recargá la página y volvé a intentar.',
  'product-reorder': 'No se pudo reordenar el producto. Recargá la página y volvé a intentar.',
  domain: 'No se pudo completar la operación. Recargá la página y volvé a intentar.',
};

function textOf(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    return typeof message === 'string' ? message : '';
  }
  return '';
}

function hasConstraint(text: string, name: string): boolean {
  return text.includes(`"${name}"`);
}

export function classifyError(error: unknown, context: AppErrorContext = 'generic'): AppError {
  const base = classifyBaseError(error);
  if (base.kind !== 'unknown') return base;

  if (base.code !== null && base.code.startsWith('22')) {
    return { ...base, kind: 'invalid-value' };
  }

  const text =
    base.code === '23505' || base.code === '23503' || base.code === '23514'
      ? textOf(error)
      : '';

  if (base.code === '23505') {
    if (hasConstraint(text, CONSTRAINTS.productName)) {
      return { ...base, kind: 'duplicate-product-name' };
    }
    if (hasConstraint(text, CONSTRAINTS.presentationName)) {
      return { ...base, kind: 'duplicate-presentation-name' };
    }
    return { ...base, kind: 'conflict' };
  }

  if (base.code === '23503') {
    if (hasConstraint(text, CONSTRAINTS.promotionItem)) {
      if (context === 'product-save' || context === 'product-delete') {
        return { ...base, kind: 'product-in-promotion' };
      }
      if (context === 'presentation-save' || context === 'presentation-delete') {
        return { ...base, kind: 'presentation-in-promotion' };
      }
      if (context === 'promotion-save') {
        return { ...base, kind: 'promotion-save' };
      }
    }
    return { ...base, kind: 'in-use' };
  }

  if (base.code === '23514') {
    if (hasConstraint(text, CONSTRAINTS.optionsPrice)) {
      return { ...base, kind: 'invalid-value', constraint: CONSTRAINTS.optionsPrice };
    }
    if (hasConstraint(text, CONSTRAINTS.businessWhatsapp)) {
      return { ...base, kind: 'invalid-value', constraint: CONSTRAINTS.businessWhatsapp };
    }
    if (hasConstraint(text, CONSTRAINTS.businessInstagram)) {
      return { ...base, kind: 'invalid-value', constraint: CONSTRAINTS.businessInstagram };
    }
    if (hasConstraint(text, CONSTRAINTS.businessAddress)) {
      return { ...base, kind: 'invalid-value', constraint: CONSTRAINTS.businessAddress };
    }
    if (hasConstraint(text, CONSTRAINTS.businessLocality)) {
      return { ...base, kind: 'invalid-value', constraint: CONSTRAINTS.businessLocality };
    }
    if (hasConstraint(text, CONSTRAINTS.businessDeliveryFee)) {
      return { ...base, kind: 'invalid-value', constraint: CONSTRAINTS.businessDeliveryFee };
    }
    if (hasConstraint(text, CONSTRAINTS.businessDeliveryFeeRequired)) {
      return { ...base, kind: 'invalid-value', constraint: CONSTRAINTS.businessDeliveryFeeRequired };
    }
    if (hasConstraint(text, CONSTRAINTS.productState) || hasConstraint(text, CONSTRAINTS.presentationState)) {
      return { ...base, kind: 'inactive-not-available' };
    }
    return { ...base, kind: 'invalid-state' };
  }

  if (base.code === 'PGRST116') return { ...base, kind: 'not-found' };

  if (base.code === 'P0001') {
    if (context === 'prices-bulk') return { ...base, kind: 'prices-bulk' };
    if (context === 'promotion-save') return { ...base, kind: 'promotion-save' };
    if (context === 'category-reorder') return { ...base, kind: 'category-reorder' };
    if (context === 'product-reorder') return { ...base, kind: 'product-reorder' };
    return { ...base, kind: 'domain' };
  }

  return base;
}

const CONSTRAINT_MESSAGES: Record<string, string> = {
  [CONSTRAINTS.optionsPrice]:
    'El precio de la opción no es válido: debe estar entre -9.999,99 y 99.999,99.',
  [CONSTRAINTS.businessWhatsapp]:
    'El WhatsApp no es válido: debe tener formato internacional (ej.: +5491123456789).',
  [CONSTRAINTS.businessInstagram]:
    'El usuario de Instagram no es válido: solo letras, números, puntos y guion bajo (hasta 30 caracteres).',
  [CONSTRAINTS.businessAddress]:
    'La dirección no es válida: acepta hasta 300 caracteres.',
  [CONSTRAINTS.businessLocality]:
    'La localidad no es válida: acepta hasta 140 caracteres.',
  [CONSTRAINTS.businessDeliveryFee]:
    'El costo de envío no es válido: debe ser 0 o mayor.',
  [CONSTRAINTS.businessDeliveryFeeRequired]:
    'Para mostrar el costo de envío en el sitio, primero cargá cuánto es.',
};

function invalidValueMessage(context: AppErrorContext, constraint?: string): string {
  if (constraint && CONSTRAINT_MESSAGES[constraint]) return CONSTRAINT_MESSAGES[constraint];
  if (context === 'presentation-save') {
    return 'El precio de la presentación no es válido: debe ser un entero entre 0 y 99.999.999.';
  }
  if (context === 'promotion-save') {
    return 'El precio o la cantidad de una presentación incluida no es válidos: precio hasta 99.999.999 y cantidad hasta 9.999.';
  }
  if (context === 'option-save') {
    return CONSTRAINT_MESSAGES[CONSTRAINTS.optionsPrice];
  }
  if (context === 'option-group-save') {
    return 'El mínimo o el máximo a elegir no es válido: deben estar entre 0 y 999.';
  }
  return 'Alguno de los valores ingresados no es válido (rango o formato).';
}

function messageFor(kind: AppErrorKind, context: AppErrorContext, constraint?: string): string {
  if (kind === 'product-in-promotion') {
    const action = context === 'product-delete' ? 'borrar' : 'guardar';
    return `No se puede ${action} el producto: una de sus presentaciones está incluida en una promoción. Quitala de la promoción y volvé a intentar.`;
  }
  if (kind === 'presentation-in-promotion') {
    const action = context === 'presentation-delete' ? 'borrar' : 'guardar';
    return `No se puede ${action} la presentación: está incluida en una promoción. Quitala de la promoción y volvé a intentar.`;
  }
  if (kind === 'invalid-value') return invalidValueMessage(context, constraint);
  return MESSAGES[kind];
}

export function formatError(error: unknown, context: AppErrorContext = 'generic'): string {
  const classified = classifyError(error, context);
  const message = messageFor(classified.kind, context, classified.constraint);
  if (classified.kind === 'unknown' && classified.code) {
    return `${message} (${classified.code})`;
  }
  return message;
}

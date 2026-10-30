import type { BaseError } from '@pedidos/core';

const MESSAGES: Record<BaseError['kind'], string> = {
  network: 'No pudimos cargar el catálogo. Revisá tu conexión y recargá la página.',
  permission: 'No pudimos cargar el catálogo. Recargá la página o intentá más tarde.',
  session: 'No pudimos cargar el catálogo. Recargá la página o intentá más tarde.',
  unknown: 'No pudimos cargar el catálogo. Recargá la página o intentá más tarde.',
};

export function storefrontErrorMessage(error: BaseError): string {
  return MESSAGES[error.kind];
}

import type { Business } from '@pedidos/core';

let activeBusiness: Business | null = null;

export function setActiveBusiness(business: Business | null): void {
  activeBusiness = business;
}

export function getActiveBusiness(): Business | null {
  return activeBusiness;
}

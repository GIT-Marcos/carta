export interface VariantCartItem {
  kind: 'variant';
  variantId: number;
  label: string;
  unit: string;
  price: number;
  quantity: number;
}

export interface PromotionCartItem {
  kind: 'promotion';
  promotionId: number;
  label: string;
  price: number;
  quantity: number;
}

export type CartItem = VariantCartItem | PromotionCartItem;

type Listener = (items: CartItem[]) => void;

const STORAGE_KEY = 'pedidos-cart';

function keyOf(item: CartItem): string {
  return item.kind === 'variant' ? `v:${item.variantId}` : `p:${item.promotionId}`;
}

function load(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

let items: CartItem[] = load();
const listeners = new Set<Listener>();

function emit(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // sin persistencia si el almacenamiento no está disponible
  }
  for (const listener of listeners) listener(items);
}

export function subscribe(listener: Listener): void {
  listeners.add(listener);
  listener(items);
}

export function addItem(item: CartItem): void {
  const existing = items.find((entry) => keyOf(entry) === keyOf(item));
  if (existing) {
    existing.quantity += item.quantity;
  } else {
    items = [...items, item];
  }
  emit();
}

export function setQuantity(index: number, quantity: number): void {
  if (index < 0 || index >= items.length || quantity < 1) return;
  items[index].quantity = quantity;
  emit();
}

export function removeItem(index: number): void {
  if (index < 0 || index >= items.length) return;
  items = items.filter((_, i) => i !== index);
  emit();
}

export function clearCart(): void {
  items = [];
  emit();
}

export function countOf(list: CartItem[]): number {
  return list.reduce((sum, item) => sum + item.quantity, 0);
}

export function totalOf(list: CartItem[]): number {
  return list.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

export function getItems(): CartItem[] {
  return items;
}

// Carrito client-side: guarda SOLO referencias { kind, id, quantity }.
// Precio, label y estado se resuelven del catálogo vigente vía resolveCart;
// nunca se persisten precios (spec docs/specs/carrito-whatsapp.md).
import type { Catalog, CatalogProduct } from './catalog';
import type { Option, Promotion, Variant, VariantUnit } from './types';
import { isAvailableToday } from './days';
import type { WhatsAppLine } from './whatsapp';

export interface VariantCartItem {
  kind: 'variant';
  id: number;
  quantity: number;
  options?: number[];
}

export interface PromotionCartItem {
  kind: 'promotion';
  id: number;
  quantity: number;
}

export type CartItem = VariantCartItem | PromotionCartItem;

export interface ResolvedOption {
  id: number;
  name: string;
  price_delta: number;
}

export interface ResolvedVariantLine {
  kind: 'variant';
  id: number;
  quantity: number;
  label: string;
  unit: VariantUnit;
  price: number;
  options: ResolvedOption[];
}

export interface ResolvedPromotionLine {
  kind: 'promotion';
  id: number;
  quantity: number;
  label: string;
  price: number;
}

export type ResolvedLine = ResolvedVariantLine | ResolvedPromotionLine;

export interface ResolvedCart {
  lines: ResolvedLine[];
  dropped: CartItem[];
}

const STORAGE_KEY = 'pedidos-cart';

type Listener = (items: CartItem[]) => void;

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

export function getItems(): CartItem[] {
  return items;
}

function normalizeOptions(options?: number[]): number[] {
  return Array.from(new Set(options ?? [])).sort((a, b) => a - b);
}

function sameLine(a: CartItem, b: CartItem): boolean {
  if (a.kind !== b.kind || a.id !== b.id) return false;
  if (a.kind === 'variant' && b.kind === 'variant') {
    const left = normalizeOptions(a.options);
    const right = normalizeOptions(b.options);
    return left.length === right.length && left.every((value, index) => value === right[index]);
  }
  return true;
}

export function addItem(item: CartItem): void {
  const normalized: CartItem =
    item.kind === 'variant' ? { ...item, options: normalizeOptions(item.options) } : item;
  const existing = items.find((entry) => sameLine(entry, normalized));
  if (existing) {
    existing.quantity += normalized.quantity;
    items = [...items];
  } else {
    items = [...items, normalized];
  }
  emit();
}

export function setQuantity(index: number, quantity: number): void {
  if (index < 0 || index >= items.length || quantity < 1) return;
  items = items.map((entry, i) => (i === index ? { ...entry, quantity } : entry));
  emit();
}

export function removeItem(index: number): void {
  if (index < 0 || index >= items.length) return;
  items = items.filter((_, i) => i !== index);
  emit();
}

export function setItems(next: CartItem[]): void {
  items = next;
  emit();
}

export function clearCart(): void {
  items = [];
  emit();
}

export function countOf(list: CartItem[]): number {
  return list.reduce((sum, item) => sum + item.quantity, 0);
}

export function totalOf(lines: ResolvedLine[]): number {
  return lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
}

export function whatsappLinesOf(lines: ResolvedLine[]): WhatsAppLine[] {
  return lines.map((line) =>
    line.kind === 'variant'
      ? {
          quantity: line.quantity,
          label: line.label,
          unit: line.unit,
          options: line.options.length > 0 ? line.options.map((option) => option.name) : undefined,
        }
      : { quantity: line.quantity, label: line.label },
  );
}

function variantLabel(productName: string, variant: Variant): string {
  const sizePart = variant.size ? ` (${variant.size})` : '';
  return `${productName} ${variant.name}${sizePart}`;
}

export function resolveCart(catalog: Catalog, list: CartItem[]): ResolvedCart {
  const products = new Map<number, CatalogProduct>();
  const variants = new Map<number, Variant>();
  const options = new Map<number, Option>();
  for (const entry of [...catalog.categories.flatMap((category) => category.products), ...catalog.uncategorized]) {
    products.set(entry.product.id, entry);
    for (const variant of entry.variants) variants.set(variant.id, variant);
    for (const optionGroup of entry.optionGroups) {
      for (const option of optionGroup.options) options.set(option.id, option);
    }
  }

  const promotions = new Map<number, Promotion>();
  for (const entry of catalog.promotions) promotions.set(entry.promotion.id, entry.promotion);

  const lines: ResolvedLine[] = [];
  const dropped: CartItem[] = [];

  for (const item of list) {
    if (item.kind === 'variant') {
      const variant = variants.get(item.id);
      const catalogProduct = variant ? products.get(variant.product_id) : undefined;
      const resolvedOptions: ResolvedOption[] = [];
      let optionsValid = true;
      for (const optionId of normalizeOptions(item.options)) {
        const option = options.get(optionId);
        if (!option) {
          optionsValid = false;
          break;
        }
        resolvedOptions.push({
          id: option.id,
          name: option.name,
          price_delta: Number(option.price_delta),
        });
      }
      const valid =
        !!variant &&
        !!catalogProduct &&
        variant.is_active &&
        variant.is_available &&
        catalogProduct.product.is_active &&
        catalogProduct.product.is_available &&
        optionsValid;
      if (!valid || !variant || !catalogProduct) {
        dropped.push(item);
        continue;
      }
      const price = Math.max(
        0,
        Number(variant.price) + resolvedOptions.reduce((sum, option) => sum + option.price_delta, 0),
      );
      lines.push({
        kind: 'variant',
        id: item.id,
        quantity: item.quantity,
        label: variantLabel(catalogProduct.product.name, variant),
        unit: variant.unit,
        price,
        options: resolvedOptions,
      });
    } else {
      const promotion = promotions.get(item.id);
      const valid =
        !!promotion &&
        promotion.is_active &&
        promotion.is_available &&
        isAvailableToday(promotion.days);
      if (!valid || !promotion) {
        dropped.push(item);
        continue;
      }
      lines.push({
        kind: 'promotion',
        id: item.id,
        quantity: item.quantity,
        label: promotion.name,
        price: Number(promotion.price),
      });
    }
  }

  return { lines, dropped };
}

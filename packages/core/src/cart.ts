// Carrito client-side: guarda SOLO referencias { kind, id, quantity, options }.
// Precio, label y estado se resuelven del catálogo vigente vía resolveCart;
// nunca se persisten precios (docs/arquitectura.md §12).
import type { Catalog, CatalogPromotion } from './catalog.ts';
import { evaluatePromotion, indexCatalog, isCategoryUnavailable } from './catalog.ts';
import type { OptionGroup, Presentation } from './types.ts';
import type { WhatsAppLine } from './whatsapp.ts';

export interface PresentationCartItem {
  kind: 'presentation';
  id: number;
  quantity: number;
  options?: number[];
}

export interface PromotionCartItem {
  kind: 'promotion';
  id: number;
  quantity: number;
}

export type CartItem = PresentationCartItem | PromotionCartItem;

export interface ResolvedOption {
  id: number;
  name: string;
  price_delta: number;
}

export interface ResolvedPresentationLine {
  kind: 'presentation';
  id: number;
  quantity: number;
  label: string;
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

export type ResolvedLine = ResolvedPresentationLine | ResolvedPromotionLine;

export interface ResolvedCart {
  lines: ResolvedLine[];
  dropped: CartItem[];
}

const STORAGE_KEY = 'carta-cart';

type Listener = (items: CartItem[]) => void;

function load(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const clean = sanitizeItems(JSON.parse(raw));
    writeStorage(clean);
    return clean;
  } catch {
    writeStorage([]);
    return [];
  }
}

let items: CartItem[] = load();
const listeners = new Set<Listener>();

function writeStorage(list: CartItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // sin persistencia si el almacenamiento no está disponible
  }
}

function emit(): void {
  writeStorage(items);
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
  if (a.kind === 'presentation' && b.kind === 'presentation') {
    const left = normalizeOptions(a.options);
    const right = normalizeOptions(b.options);
    return left.length === right.length && left.every((value, index) => value === right[index]);
  }
  return true;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function sanitizeItem(value: unknown): CartItem | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Record<string, unknown>;
  const { kind, id, quantity } = candidate;
  if (kind !== 'presentation' && kind !== 'promotion') return null;
  if (!isPositiveInt(id) || !isPositiveInt(quantity)) return null;
  if (kind === 'promotion') return { kind, id, quantity };
  if (!('options' in candidate) || candidate.options === undefined) {
    return { kind, id, quantity };
  }
  if (!Array.isArray(candidate.options)) return null;
  const options = candidate.options;
  if (!options.every(isPositiveInt)) return null;
  return { kind, id, quantity, options: normalizeOptions(options) };
}

function mergeItems(list: CartItem[]): CartItem[] {
  const merged: CartItem[] = [];
  for (const item of list) {
    const existing = merged.find((entry) => sameLine(entry, item));
    if (existing) existing.quantity += item.quantity;
    else merged.push(item);
  }
  return merged;
}

function sanitizeItems(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const valid: CartItem[] = [];
  for (const entry of value) {
    const item = sanitizeItem(entry);
    if (item) valid.push(item);
  }
  return mergeItems(valid);
}

export function addItem(item: CartItem): void {
  const normalized = sanitizeItem(item);
  if (!normalized) return;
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
  if (index < 0 || index >= items.length) return;
  if (!Number.isInteger(quantity) || quantity < 1) return;
  items = items.map((entry, i) => (i === index ? { ...entry, quantity } : entry));
  emit();
}

export function removeItem(index: number): void {
  if (index < 0 || index >= items.length) return;
  items = items.filter((_, i) => i !== index);
  emit();
}

export function setItems(next: CartItem[]): void {
  items = sanitizeItems(next);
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
    line.kind === 'presentation'
      ? {
          quantity: line.quantity,
          label: line.label,
          options: line.options.length > 0 ? line.options.map((option) => option.name) : undefined,
        }
      : { quantity: line.quantity, label: line.label },
  );
}

function presentationLabel(productName: string, presentation: Presentation): string {
  return `${productName} ${presentation.name}`;
}

export function resolveCart(catalog: Catalog, list: CartItem[]): ResolvedCart {
  const index = indexCatalog(catalog);

  const promotions = new Map<number, CatalogPromotion>();
  for (const entry of catalog.promotions) promotions.set(entry.promotion.id, entry);

  const lines: ResolvedLine[] = [];
  const dropped: CartItem[] = [];

  for (const item of list) {
    if (item.kind === 'presentation') {
      const presentation = index.presentations.get(item.id);
      const catalogProduct = presentation ? index.products.get(presentation.product_id) : undefined;
      const resolvedOptions: ResolvedOption[] = [];
      const groupByOption = new Map<number, OptionGroup>();
      const selectedByGroup = new Map<number, number>();
      let optionsValid = !!catalogProduct;

      if (catalogProduct) {
        for (const optionGroup of catalogProduct.optionGroups) {
          for (const option of optionGroup.options) groupByOption.set(option.id, optionGroup.group);
        }

        for (const optionId of normalizeOptions(item.options)) {
          const option = index.options.get(optionId);
          const group = groupByOption.get(optionId);
          if (!option || !group) {
            optionsValid = false;
            break;
          }
          resolvedOptions.push({
            id: option.id,
            name: option.name,
            price_delta: Number(option.price_delta),
          });
          selectedByGroup.set(group.id, (selectedByGroup.get(group.id) ?? 0) + 1);
        }

        if (optionsValid) {
          for (const optionGroup of catalogProduct.optionGroups) {
            const selected = selectedByGroup.get(optionGroup.group.id) ?? 0;
            const { min_select: min, max_select: max } = optionGroup.group;
            if (selected < min || (max != null && selected > max)) {
              optionsValid = false;
              break;
            }
          }
        }
      }
      const valid =
        !!presentation &&
        !!catalogProduct &&
        presentation.is_active &&
        presentation.is_available &&
        catalogProduct.product.is_active &&
        catalogProduct.product.is_available &&
        !isCategoryUnavailable(catalogProduct) &&
        optionsValid;
      if (!valid || !presentation || !catalogProduct) {
        dropped.push(item);
        continue;
      }
      const price = Math.max(
        0,
        Number(presentation.price) + resolvedOptions.reduce((sum, option) => sum + option.price_delta, 0),
      );
      lines.push({
        kind: 'presentation',
        id: item.id,
        quantity: item.quantity,
        label: presentationLabel(catalogProduct.product.name, presentation),
        price,
        options: resolvedOptions,
      });
    } else {
      const entry = promotions.get(item.id);
      const valid = !!entry && evaluatePromotion(entry, index).isSellable;
      if (!valid || !entry) {
        dropped.push(item);
        continue;
      }
      lines.push({
        kind: 'promotion',
        id: item.id,
        quantity: item.quantity,
        label: entry.promotion.name,
        price: Number(entry.promotion.price),
      });
    }
  }

  return { lines, dropped };
}

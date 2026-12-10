import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Catalog } from '../src/catalog.ts';

// cart.ts ejecuta load() al importar el módulo: el stub va ANTES del import dinámico.
const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  },
  configurable: true,
  writable: true,
});

const { resolveCart, setItems, getItems, clearCart } = await import('../src/cart.ts');

const CATEGORY = { id: 1, business_id: 1, name: 'Pizzas', description: null, sort_order: 0, is_active: true, is_available: true };
const PRODUCT = { id: 10, business_id: 1, category_id: 1, name: 'Muzzarella', description: null, image_path: null, dietary_tags: [], allergens: [], sort_order: 0, is_active: true, is_available: true, is_recommended: false };
const PRESENTATION = { id: 100, business_id: 1, product_id: 10, name: 'Grande', price: 2500, is_active: true, is_available: true };
const PRESENTATION_BARATA = { id: 101, business_id: 1, product_id: 10, name: 'Personal', price: 100, is_active: true, is_available: true };
const GROUP = { id: 5, business_id: 1, product_id: 10, name: 'Extras', min_select: 0, max_select: null, sort_order: 0, is_active: true };
const OPTION_EXTRA = { id: 7, business_id: 1, option_group_id: 5, name: 'Queso extra', price_delta: 500, is_default: false, sort_order: 0, is_active: true };
const OPTION_DESCUENTO = { id: 8, business_id: 1, option_group_id: 5, name: 'Sin cargo', price_delta: -500, is_default: false, sort_order: 0, is_active: true };

const catalog: Catalog = {
  categories: [{
    category: CATEGORY,
    products: [{ product: PRODUCT, category: CATEGORY, presentations: [PRESENTATION, PRESENTATION_BARATA], optionGroups: [{ group: GROUP, options: [OPTION_EXTRA, OPTION_DESCUENTO] }] }],
  }],
  uncategorized: [],
  promotions: [],
};

test('resolveCart: precio = presentación + suma de price_delta', () => {
  const result = resolveCart(catalog, [{ kind: 'presentation', id: 100, quantity: 2, options: [7] }]);
  assert.equal(result.lines.length, 1);
  assert.deepEqual(result.lines[0], {
    kind: 'presentation',
    id: 100,
    quantity: 2,
    label: 'Muzzarella Grande',
    price: 3000,
    options: [{ id: 7, name: 'Queso extra', price_delta: 500 }],
  });
  assert.deepEqual(result.dropped, []);
});

test('resolveCart: delta negativo no produce precio negativo (piso en 0)', () => {
  const result = resolveCart(catalog, [{ kind: 'presentation', id: 101, quantity: 1, options: [8] }]);
  assert.equal(result.lines.length, 1);
  assert.equal(result.lines[0]!.price, 0);
  assert.deepEqual(result.dropped, []);
});

test('resolveCart: presentación inexistente cae en dropped', () => {
  const result = resolveCart(catalog, [{ kind: 'presentation', id: 9999, quantity: 1 }]);
  assert.deepEqual(result, { lines: [], dropped: [{ kind: 'presentation', id: 9999, quantity: 1 }] });
});

test('resolveCart: presentación no vendible cae en dropped', () => {
  const variante: Catalog = {
    categories: [{
      category: CATEGORY,
      products: [{ product: PRODUCT, category: CATEGORY, presentations: [{ ...PRESENTATION, is_available: false }, PRESENTATION_BARATA], optionGroups: [{ group: GROUP, options: [OPTION_EXTRA, OPTION_DESCUENTO] }] }],
    }],
    uncategorized: [],
    promotions: [],
  };
  const result = resolveCart(variante, [{ kind: 'presentation', id: 100, quantity: 1 }]);
  assert.deepEqual(result.lines, []);
  assert.deepEqual(result.dropped, [{ kind: 'presentation', id: 100, quantity: 1 }]);
});

test('resolveCart: producto oculto cae en dropped', () => {
  const variante: Catalog = {
    categories: [{
      category: CATEGORY,
      products: [{ product: { ...PRODUCT, is_active: false }, category: CATEGORY, presentations: [PRESENTATION, PRESENTATION_BARATA], optionGroups: [{ group: GROUP, options: [OPTION_EXTRA, OPTION_DESCUENTO] }] }],
    }],
    uncategorized: [],
    promotions: [],
  };
  const result = resolveCart(variante, [{ kind: 'presentation', id: 100, quantity: 1 }]);
  assert.deepEqual(result.lines, []);
  assert.deepEqual(result.dropped, [{ kind: 'presentation', id: 100, quantity: 1 }]);
});

test('resolveCart: categoría activa pero no disponible cae en dropped', () => {
  const variante: Catalog = {
    categories: [{
      category: { ...CATEGORY, is_available: false },
      products: [{ product: PRODUCT, category: { ...CATEGORY, is_available: false }, presentations: [PRESENTATION, PRESENTATION_BARATA], optionGroups: [{ group: GROUP, options: [OPTION_EXTRA, OPTION_DESCUENTO] }] }],
    }],
    uncategorized: [],
    promotions: [],
  };
  const result = resolveCart(variante, [{ kind: 'presentation', id: 100, quantity: 1 }]);
  assert.deepEqual(result.lines, []);
  assert.deepEqual(result.dropped, [{ kind: 'presentation', id: 100, quantity: 1 }]);
});

test('resolveCart: opción inexistente en el índice cae en dropped', () => {
  const result = resolveCart(catalog, [{ kind: 'presentation', id: 100, quantity: 1, options: [999] }]);
  assert.deepEqual(result, { lines: [], dropped: [{ kind: 'presentation', id: 100, quantity: 1, options: [999] }] });
});

test('setItems: duplicados con mismas opciones se fusionan sumando cantidad', () => {
  clearCart();
  setItems([
    { kind: 'presentation', id: 100, quantity: 2 },
    { kind: 'presentation', id: 100, quantity: 3 },
  ]);
  assert.deepEqual(getItems(), [{ kind: 'presentation', id: 100, quantity: 5 }]);
});

test('setItems: opciones distintas no se fusionan', () => {
  clearCart();
  setItems([
    { kind: 'presentation', id: 100, quantity: 1, options: [7] },
    { kind: 'presentation', id: 100, quantity: 1, options: [8] },
  ]);
  assert.deepEqual(getItems(), [
    { kind: 'presentation', id: 100, quantity: 1, options: [7] },
    { kind: 'presentation', id: 100, quantity: 1, options: [8] },
  ]);
});

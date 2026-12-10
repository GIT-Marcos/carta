import { test } from 'node:test';
import assert from 'node:assert/strict';

// cart.ts ejecuta load() al importar el módulo: stub, seed corrupto y recién
// después el import dinámico (node --test corre este archivo en un proceso
// propio, así que el módulo se inicializa leyendo el storage basura).
const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  },
  configurable: true,
  writable: true,
});
storage.set('carta-cart', 'no-es-json');

const { getItems, setItems } = await import('../src/cart.ts');

test('localStorage corrupto al importar: el catch de load() reescribe vacío', () => {
  assert.deepEqual(getItems(), []);
  assert.equal(storage.get('carta-cart'), '[]');
});

test('cantidades 0 / negativas / fraccionarias se filtran y el storage queda saneado', () => {
  setItems([
    { kind: 'presentation', id: 1, quantity: 0 },
    { kind: 'presentation', id: 2, quantity: -3 },
    { kind: 'promotion', id: 3, quantity: 2.5 },
    { kind: 'promotion', id: 4, quantity: 2 },
  ]);
  assert.deepEqual(getItems(), [{ kind: 'promotion', id: 4, quantity: 2 }]);
  assert.equal(storage.get('carta-cart'), JSON.stringify(getItems()));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice } from '../src/money.ts';

test('formatPrice: dos decimales', () => {
  assert.equal(formatPrice(10.5), '$10,50');
});

test('formatPrice: float casi entero se corta en centavos (sin ",00")', () => {
  assert.equal(formatPrice(2501.0000000002), '$2.501');
});

test('formatPrice: entero sin ",00"', () => {
  assert.equal(formatPrice(2501), '$2.501');
});

test('formatPrice: NaN devuelve cadena vacía', () => {
  assert.equal(formatPrice(NaN), '');
});

test('formatPrice: Infinity devuelve cadena vacía', () => {
  assert.equal(formatPrice(Infinity), '');
});

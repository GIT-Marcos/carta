import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStatus } from '../src/hours-status.ts';
import type { BusinessHour } from '../src/types.ts';

const hour = (day: number, opens: string, closes: string): BusinessHour => ({
  business_id: 1,
  day_of_week: day,
  opens_at: opens,
  closes_at: closes,
});

// Fechas fijas: lunes 2024-01-01 (getDay 1), martes 2024-01-02 (getDay 2).
const LUNES = (h: number, m: number) => new Date(2024, 0, 1, h, m);
const MARTES = (h: number, m: number) => new Date(2024, 0, 2, h, m);

test('cruce de medianoche: parte previa del lunes (23:30) está abierta', () => {
  const status = openStatus([hour(1, '22:00:00', '02:00:00')], LUNES(23, 30));
  assert.deepEqual(status, { state: 'open', nextOpening: null });
});

test('cruce de medianoche: cola del día siguiente (martes 00:30) está abierta', () => {
  const status = openStatus([hour(1, '22:00:00', '02:00:00')], MARTES(0, 30));
  assert.deepEqual(status, { state: 'open', nextOpening: null });
});

test('límite inferior inclusive: lunes 22:00 exacto está abierto', () => {
  const status = openStatus([hour(1, '22:00:00', '02:00:00')], LUNES(22, 0));
  assert.deepEqual(status, { state: 'open', nextOpening: null });
});

test('límite superior exclusive: martes 02:00 exacto está cerrado con próxima apertura en 6 días', () => {
  const status = openStatus([hour(1, '22:00:00', '02:00:00')], MARTES(2, 0));
  assert.deepEqual(status, {
    state: 'closed',
    nextOpening: { day: 1, time: '22:00:00', daysUntil: 6 },
  });
});

test('turno de hoy ya iniciado: daysUntil 7, no 0', () => {
  const status = openStatus([hour(1, '09:00:00', '12:00:00')], LUNES(14, 0));
  assert.deepEqual(status, {
    state: 'closed',
    nextOpening: { day: 1, time: '09:00:00', daysUntil: 7 },
  });
});

test('horario vacío: cerrado sin próxima apertura', () => {
  const status = openStatus([], LUNES(10, 0));
  assert.deepEqual(status, { state: 'closed', nextOpening: null });
});

test('próxima apertura mínima entre turnos: jueves le gana a viernes', () => {
  const status = openStatus(
    [hour(4, '18:00:00', '23:00:00'), hour(5, '09:00:00', '14:00:00')],
    LUNES(10, 0),
  );
  assert.deepEqual(status, {
    state: 'closed',
    nextOpening: { day: 4, time: '18:00:00', daysUntil: 3 },
  });
});

test('turno futuro de hoy gana: daysUntil 0', () => {
  const status = openStatus(
    [hour(1, '18:00:00', '23:00:00'), hour(4, '18:00:00', '23:00:00')],
    LUNES(10, 0),
  );
  assert.deepEqual(status, {
    state: 'closed',
    nextOpening: { day: 1, time: '18:00:00', daysUntil: 0 },
  });
});

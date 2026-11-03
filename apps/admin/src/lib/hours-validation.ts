import { DAY_LABELS } from '@pedidos/core';

export interface HoursRowInput {
  opens_at: string; // HH:MM o ''
  closes_at: string;
}

export interface HoursDayInput {
  day: number; // 0=domingo … 6=sábado
  rows: HoursRowInput[];
}

export interface HoursRowValidation {
  index: number;
  messages: string[];
  invalidFields: ('opens_at' | 'closes_at')[];
}

export interface HoursDayValidation {
  day: number;
  messages: string[];
  rows: HoursRowValidation[];
}

export interface HoursValidationFocus {
  day: number;
  row: number;
  field: 'opens_at' | 'closes_at';
}

export interface HoursValidationResult {
  valid: boolean;
  days: HoursDayValidation[];
  firstInvalid: HoursValidationFocus | null;
}

const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

function toMinutes(value: string): number | null {
  if (!TIME_PATTERN.test(value)) return null;
  const [hours, minutes] = value.split(':');
  return Number(hours) * 60 + Number(minutes);
}

function dayLabel(day: number): string {
  return DAY_LABELS[day] ?? String(day);
}

function addUnique(list: string[], value: string): void {
  if (!list.includes(value)) list.push(value);
}

function addField(row: HoursRowValidation, field: 'opens_at' | 'closes_at'): void {
  if (!row.invalidFields.includes(field)) row.invalidFields.push(field);
}

function hasErrors(row: HoursRowValidation): boolean {
  return row.messages.length > 0 || row.invalidFields.length > 0;
}

export function isCopyableDay(day: HoursDayInput): boolean {
  if (day.rows.length === 0) return false;
  const starts = new Set<string>();
  for (const row of day.rows) {
    if (row.opens_at === '' || row.closes_at === '') return false;
    if (row.opens_at === row.closes_at) return false;
    starts.add(row.opens_at);
  }
  return starts.size === day.rows.length;
}

interface Span {
  day: number;
  index: number;
  opens_at: string;
  closes_at: string;
  start: number;
  end: number;
  row: HoursRowValidation;
  dayResult: HoursDayValidation;
}

export function validateHours(days: readonly HoursDayInput[]): HoursValidationResult {
  const results: HoursDayValidation[] = days.map((day) => ({
    day: day.day,
    messages: [],
    rows: day.rows.map((_, index) => ({
      index,
      messages: [],
      invalidFields: [],
    })),
  }));

  days.forEach((day, dayIndex) => {
    const result = results[dayIndex];
    const label = dayLabel(day.day);

    day.rows.forEach((row, rowIndex) => {
      const rowResult = result.rows[rowIndex];
      const number = rowIndex + 1;
      const bothEmpty = row.opens_at === '' && row.closes_at === '';
      const opensEmpty = row.opens_at === '';
      const closesEmpty = row.closes_at === '';

      if (bothEmpty) {
        const message = `Completá el inicio y el fin de ${label}, turno ${number}.`;
        rowResult.messages.push(message);
        addField(rowResult, 'opens_at');
        addField(rowResult, 'closes_at');
        addUnique(result.messages, message);
      } else if (opensEmpty) {
        const message = `Completá el inicio de ${label}, turno ${number}.`;
        rowResult.messages.push(message);
        addField(rowResult, 'opens_at');
        addUnique(result.messages, message);
      } else if (closesEmpty) {
        const message = `Completá el fin de ${label}, turno ${number}.`;
        rowResult.messages.push(message);
        addField(rowResult, 'closes_at');
        addUnique(result.messages, message);
      } else if (row.opens_at === row.closes_at) {
        const message = `El inicio y el fin no pueden ser iguales (${label}, turno ${number}).`;
        rowResult.messages.push(message);
        addField(rowResult, 'opens_at');
        addField(rowResult, 'closes_at');
        addUnique(result.messages, message);
      }
    });

    for (let i = 0; i < day.rows.length; i += 1) {
      const a = day.rows[i];
      if (a.opens_at === '') continue;
      for (let j = i + 1; j < day.rows.length; j += 1) {
        const b = day.rows[j];
        if (b.opens_at !== a.opens_at) continue;
        const message = `Los turnos ${i + 1} y ${j + 1} de ${label} empiezan a las ${a.opens_at}.`;
        addUnique(result.rows[i].messages, message);
        addUnique(result.rows[j].messages, message);
        addUnique(result.messages, message);
        addField(result.rows[i], 'opens_at');
        addField(result.rows[j], 'opens_at');
      }
    }
  });

  const spans: Span[] = [];
  days.forEach((day, dayIndex) => {
    day.rows.forEach((row, rowIndex) => {
      if (row.opens_at === '' || row.closes_at === '') return;
      const opensMin = toMinutes(row.opens_at);
      const closesMin = toMinutes(row.closes_at);
      if (opensMin === null || closesMin === null) return;
      if (opensMin === closesMin) return;
      const start = day.day * 1440 + opensMin;
      const duration = (closesMin - opensMin + 1440) % 1440;
      spans.push({
        day: day.day,
        index: rowIndex,
        opens_at: row.opens_at,
        closes_at: row.closes_at,
        start,
        end: start + duration,
        row: results[dayIndex].rows[rowIndex],
        dayResult: results[dayIndex],
      });
    });
  });

  for (let i = 0; i < spans.length; i += 1) {
    const a = spans[i];
    for (let j = i + 1; j < spans.length; j += 1) {
      const b = spans[j];
      if (a.day === b.day && a.opens_at === b.opens_at) continue;
      let overlaps = false;
      for (const shift of [-10080, 0, 10080]) {
        if (a.start < b.end + shift && b.start + shift < a.end) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) continue;
      const message = `Hay horarios superpuestos entre ${spanLabel(a)} y ${spanLabel(b)}.`;
      addUnique(a.row.messages, message);
      addUnique(b.row.messages, message);
      addUnique(a.dayResult.messages, message);
      addUnique(b.dayResult.messages, message);
      addField(a.row, 'opens_at');
      addField(a.row, 'closes_at');
      addField(b.row, 'opens_at');
      addField(b.row, 'closes_at');
    }
  }

  let firstInvalid: HoursValidationFocus | null = null;
  for (const result of results) {
    const row = result.rows.find(hasErrors);
    if (row) {
      firstInvalid = { day: result.day, row: row.index, field: row.invalidFields[0] ?? 'opens_at' };
      break;
    }
  }

  return {
    valid: results.every((day) => day.messages.length === 0),
    days: results,
    firstInvalid,
  };
}

function spanLabel(span: Span): string {
  return `${dayLabel(span.day)}, turno ${span.index + 1} (${span.opens_at}–${span.closes_at})`;
}

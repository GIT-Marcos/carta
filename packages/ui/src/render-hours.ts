import { DAY_DISPLAY_ORDER, DAY_LABELS } from '@carta/core';
import type { BusinessHour } from '@carta/core';
import { h } from './dom';
import { clock, createIcon } from './icons';

export function normalizeTime(value: string): string {
  return value.slice(0, 5);
}

function intervalsOf(hours: readonly BusinessHour[]): string {
  return [...hours]
    .sort((a, b) => normalizeTime(a.opens_at).localeCompare(normalizeTime(b.opens_at)))
    .map((hour) => `${normalizeTime(hour.opens_at)}–${normalizeTime(hour.closes_at)}`)
    .join(' y ');
}

function groupLine(start: number, end: number, intervals: string): string {
  if (start === end) return `${DAY_LABELS[start]} ${intervals}`;
  return `${DAY_LABELS[start]} a ${DAY_LABELS[end]} ${intervals}`;
}

export function hoursLines(hours: readonly BusinessHour[]): string[] {
  const byDay = new Map<number, BusinessHour[]>();
  for (const hour of hours) {
    const list = byDay.get(hour.day_of_week);
    if (list) list.push(hour);
    else byDay.set(hour.day_of_week, [hour]);
  }

  const dayIntervals = new Map<number, string>();
  for (const day of DAY_DISPLAY_ORDER) {
    const list = byDay.get(day);
    if (list && list.length > 0) dayIntervals.set(day, intervalsOf(list));
  }
  if (dayIntervals.size === 0) return [];

  const distinct = new Set(dayIntervals.values());
  if (dayIntervals.size === DAY_DISPLAY_ORDER.length && distinct.size === 1) {
    return [`Todos los días ${[...distinct][0]}`];
  }

  const lines: string[] = [];
  let groupStart: number | null = null;
  let groupEnd: number | null = null;
  let groupIntervals: string | null = null;

  for (const day of DAY_DISPLAY_ORDER) {
    const intervals = dayIntervals.get(day) ?? null;
    if (intervals === null) {
      if (groupStart !== null && groupEnd !== null && groupIntervals !== null) {
        lines.push(groupLine(groupStart, groupEnd, groupIntervals));
      }
      groupStart = null;
      groupEnd = null;
      groupIntervals = null;
      lines.push(`${DAY_LABELS[day]} cerrado`);
      continue;
    }
    if (groupIntervals !== null && intervals === groupIntervals) {
      groupEnd = day;
      continue;
    }
    if (groupStart !== null && groupEnd !== null && groupIntervals !== null) {
      lines.push(groupLine(groupStart, groupEnd, groupIntervals));
    }
    groupStart = day;
    groupEnd = day;
    groupIntervals = intervals;
  }

  if (groupStart !== null && groupEnd !== null && groupIntervals !== null) {
    lines.push(groupLine(groupStart, groupEnd, groupIntervals));
  }

  return lines;
}

export function renderHours(hours: readonly BusinessHour[]): void {
  const footer = document.getElementById('store-footer');
  if (!footer) return;
  // renderShell ubica las columnas en .footer__inner; si aún no existe,
  // el propio footer mantiene el comportamiento anterior.
  const target = footer.querySelector<HTMLElement>('.footer__inner') ?? footer;
  const existing = target.querySelector<HTMLElement>('.hours');
  const lines = hoursLines(hours);
  if (lines.length === 0) {
    existing?.remove();
    return;
  }

  const section = h('section', { class: 'hours' });
  section.append(h('h2', { class: 'hours__title' }, createIcon(clock), 'Horarios'));
  const list = h('ul', { class: 'hours__list' });
  for (const line of lines) list.append(h('li', { class: 'hours__item' }, line));
  section.append(list);
  if (existing) existing.replaceWith(section);
  else target.append(section);
}

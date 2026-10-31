import { DAY_DISPLAY_ORDER, DAY_LABELS, loadBusinessHours } from '@pedidos/core';
import type { BusinessHour, BusinessHourInput } from '@pedidos/core';
import { supabase } from './supabase';
import { classifyError, formatError } from './errors';
import { h } from './ui';
import { clearFormError, formErrorMessage, showFormError } from './form';
import type { AppContext } from './types';

interface HourRow {
  el: HTMLDivElement;
  startLabel: HTMLLabelElement;
  endLabel: HTMLLabelElement;
  start: HTMLInputElement;
  end: HTMLInputElement;
  remove: HTMLButtonElement;
}

interface DayEditor {
  day: number;
  fieldset: HTMLFieldSetElement;
  closed: HTMLInputElement;
  intervals: HTMLDivElement;
  add: HTMLButtonElement;
  rows: HourRow[];
}

function createDayEditor(day: number, existing: BusinessHour[]): DayEditor {
  const dayName = DAY_LABELS[day];
  const closedId = `hours-${day}-closed`;
  const closed = h('input', { type: 'checkbox', id: closedId });
  const intervals = h('div', { class: 'hours__intervals' });
  const add = h(
    'button',
    {
      class: 'btn btn--link',
      type: 'button',
      'aria-label': `Agregar horario de ${dayName}`,
    },
    'Agregar horario',
  );
  const fieldset = h('fieldset', { class: 'hours__day' });
  fieldset.append(
    h('legend', {}, dayName),
    h('div', { class: 'checkbox-field' }, closed, h('label', { for: closedId }, 'Cerrado')),
    intervals,
    h('div', { class: 'hours__actions' }, add),
  );

  const state: DayEditor = { day, fieldset, closed, intervals, add, rows: [] };

  function reindex(): void {
    state.rows.forEach((row, index) => {
      const number = index + 1;
      const startId = `hours-${state.day}-${index}-start`;
      const endId = `hours-${state.day}-${index}-end`;
      row.start.id = startId;
      row.startLabel.htmlFor = startId;
      row.start.setAttribute('aria-label', `Inicio de ${dayName} ${number}`);
      row.end.id = endId;
      row.endLabel.htmlFor = endId;
      row.end.setAttribute('aria-label', `Fin de ${dayName} ${number}`);
      row.remove.setAttribute('aria-label', `Quitar horario de ${dayName} ${number}`);
    });
  }

  function appendRow(values?: { opens_at?: string; closes_at?: string }): HourRow {
    const startLabel = h('label', {}, 'Inicio');
    const start = h('input', { class: 'field__input', type: 'time', step: '60' });
    const endLabel = h('label', {}, 'Fin');
    const end = h('input', { class: 'field__input', type: 'time', step: '60' });
    start.value = values?.opens_at?.slice(0, 5) ?? '';
    end.value = values?.closes_at?.slice(0, 5) ?? '';

    const el = h('div', { class: 'hours__interval' });
    const remove = h('button', { class: 'btn btn--link', type: 'button' }, 'Quitar');
    const row: HourRow = { el, startLabel, endLabel, start, end, remove };

    remove.addEventListener('click', () => {
      const index = state.rows.indexOf(row);
      el.remove();
      state.rows = state.rows.filter((current) => current !== row);
      reindex();
      const next = state.rows[index] ?? state.rows[index - 1];
      (next ? next.start : state.add).focus();
    });

    el.append(startLabel, start, endLabel, end, remove);
    state.intervals.append(el);
    state.rows.push(row);
    reindex();
    return row;
  }

  function syncClosed(): void {
    const isClosed = state.closed.checked;
    state.intervals.hidden = isClosed;
    state.add.disabled = isClosed;
    if (isClosed) {
      for (const row of state.rows) row.el.remove();
      state.rows = [];
    } else if (state.rows.length === 0) {
      appendRow();
    }
  }

  closed.checked = existing.length === 0;
  closed.addEventListener('change', syncClosed);
  add.addEventListener('click', () => {
    if (state.closed.checked) return;
    appendRow().start.focus();
  });

  for (const hour of existing) {
    appendRow({ opens_at: hour.opens_at, closes_at: hour.closes_at });
  }
  syncClosed();

  return state;
}

function rpcMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim() !== '') return message;
  }
  return formatError(error);
}

export async function mountBusinessHours(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  let hours: BusinessHour[];

  try {
    hours = await loadBusinessHours(supabase, businessId);
  } catch (error) {
    console.error('[admin:hours-load]', error);
    const section = h('section', { class: 'card hours' });
    section.append(
      h('h3', { class: 'hours__title' }, 'Horarios de atención'),
      h('p', { class: 'form__error', role: 'alert' }, 'No se pudieron cargar los horarios. Recargá la página.'),
    );
    root.append(section);
    return;
  }

  const byDay = new Map<number, BusinessHour[]>();
  for (const hour of hours) {
    const list = byDay.get(hour.day_of_week);
    if (list) list.push(hour);
    else byDay.set(hour.day_of_week, [hour]);
  }

  const editors = DAY_DISPLAY_ORDER.map((day) => {
    const existing = (byDay.get(day) ?? [])
      .slice()
      .sort((a, b) => a.opens_at.localeCompare(b.opens_at));
    return createDayEditor(day, existing);
  });

  const section = h('section', { class: 'card hours' });
  const form = h('form');
  const status = h('p', { class: 'form__status', role: 'status' });
  status.hidden = true;
  const save = h('button', { class: 'btn btn--primary', type: 'submit' }, 'Guardar horarios');

  form.append(formErrorMessage());
  for (const editor of editors) form.append(editor.fieldset);
  form.append(h('div', { class: 'button-group' }, save), status);

  function markDirty(): void {
    status.hidden = true;
    clearFormError(form);
  }

  form.addEventListener('input', markDirty);
  form.addEventListener('click', markDirty);

  function buildPayload(): BusinessHourInput[] | null {
    const payload: BusinessHourInput[] = [];
    for (const editor of editors) {
      if (editor.closed.checked) continue;
      const dayName = DAY_LABELS[editor.day];
      if (editor.rows.length === 0) {
        showFormError(form, `El día ${dayName} está abierto: agregá al menos un horario.`);
        editor.add.focus();
        return null;
      }
      for (const row of editor.rows) {
        if (row.start.value === '' || row.end.value === '') {
          showFormError(form, `Completá el inicio y el fin de ${dayName}.`);
          (row.start.value === '' ? row.start : row.end).focus();
          return null;
        }
        if (row.start.value === row.end.value) {
          showFormError(form, `El inicio y el fin no pueden ser iguales (${dayName}).`);
          row.start.focus();
          return null;
        }
        payload.push({
          day_of_week: editor.day,
          opens_at: row.start.value,
          closes_at: row.end.value,
        });
      }
    }
    return payload;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormError(form);
    status.hidden = true;
    const payload = buildPayload();
    if (payload === null) return;

    save.disabled = true;
    try {
      const { error } = await supabase.rpc('save_business_hours', {
        p_business_id: businessId,
        p_hours: payload,
      });
      if (error) throw error;
      status.textContent = 'Horarios guardados.';
      status.hidden = false;
    } catch (error) {
      console.error('[admin:hours-save]', error);
      const message = classifyError(error).code === 'P0001' ? rpcMessage(error) : formatError(error);
      showFormError(form, message);
    } finally {
      save.disabled = false;
    }
  });

  section.append(h('h3', { class: 'hours__title' }, 'Horarios de atención'), form);
  root.append(section);
}

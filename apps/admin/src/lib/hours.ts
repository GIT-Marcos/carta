import { DAY_DISPLAY_ORDER, DAY_LABELS, loadBusinessHours } from '@pedidos/core';
import type { BusinessHour, BusinessHourInput } from '@pedidos/core';
import { supabase } from './supabase';
import { classifyError, formatError } from './errors';
import { h, showFormDialog } from './ui';
import { clearFormError, formErrorMessage, showFormError } from './form';
import type { AppContext } from './types';
import { validateHours, isCopyableDay } from './hours-validation';
import type { HoursDayInput, HoursValidationResult } from './hours-validation';

interface HourRow {
  el: HTMLDivElement;
  startLabel: HTMLLabelElement;
  endLabel: HTMLLabelElement;
  start: HTMLInputElement;
  end: HTMLInputElement;
  overnight: HTMLSpanElement;
  remove: HTMLButtonElement;
}

interface DayEditor {
  day: number;
  fieldset: HTMLFieldSetElement;
  open: HTMLInputElement;
  toggleState: HTMLSpanElement;
  intervals: HTMLDivElement;
  add: HTMLButtonElement;
  copy: HTMLButtonElement;
  error: HTMLParagraphElement;
  rows: HourRow[];
}

type StatusKind = 'idle' | 'dirty' | 'saving' | 'saved';

function reindex(editor: DayEditor): void {
  const dayName = DAY_LABELS[editor.day];
  editor.rows.forEach((row, index) => {
    const number = index + 1;
    const startId = `hours-${editor.day}-${index}-start`;
    const endId = `hours-${editor.day}-${index}-end`;
    row.start.id = startId;
    row.startLabel.htmlFor = startId;
    row.start.setAttribute('aria-label', `Inicio de ${dayName}, turno ${number}`);
    row.end.id = endId;
    row.endLabel.htmlFor = endId;
    row.end.setAttribute('aria-label', `Fin de ${dayName}, turno ${number}`);
    row.remove.setAttribute('aria-label', `Quitar horario de ${dayName}, turno ${number}`);
  });
}

function updateOvernight(row: HourRow): void {
  row.overnight.hidden = !(
    row.start.value !== '' &&
    row.end.value !== '' &&
    row.end.value < row.start.value
  );
}

function appendRow(
  editor: DayEditor,
  values?: { opens_at?: string; closes_at?: string },
): HourRow {
  const startLabel = h('label', {}, 'Inicio');
  const start = h('input', { class: 'field__input', type: 'time', step: '60' });
  const endLabel = h('label', {}, 'Fin');
  const end = h('input', { class: 'field__input', type: 'time', step: '60' });
  start.value = values?.opens_at?.slice(0, 5) ?? '';
  end.value = values?.closes_at?.slice(0, 5) ?? '';
  const overnight = h(
    'span',
    { class: 'hours__overnight', title: 'Termina al día siguiente' },
    '+1',
    h('span', { class: 'visually-hidden' }, ' (día siguiente)'),
  );

  const el = h('div', { class: 'hours__interval' });
  const remove = h('button', { class: 'btn btn--link hours__remove', type: 'button' }, 'Quitar');
  const row: HourRow = { el, startLabel, endLabel, start, end, overnight, remove };

  start.addEventListener('input', () => updateOvernight(row));
  end.addEventListener('input', () => updateOvernight(row));

  el.append(startLabel, start, endLabel, end, overnight, remove);
  editor.intervals.append(el);
  editor.rows.push(row);
  reindex(editor);
  updateOvernight(row);
  return row;
}

function syncOpen(editor: DayEditor): void {
  const isOpen = editor.open.checked;
  editor.intervals.hidden = !isOpen;
  editor.add.disabled = !isOpen;
  editor.toggleState.textContent = isOpen ? 'Abierto' : 'Cerrado';
  for (const row of editor.rows) {
    row.start.disabled = !isOpen;
    row.end.disabled = !isOpen;
    row.remove.disabled = !isOpen;
  }
}

function removeRow(editor: DayEditor, row: HourRow): void {
  const index = editor.rows.indexOf(row);
  row.el.remove();
  editor.rows = editor.rows.filter((current) => current !== row);
  reindex(editor);
  const next = editor.rows[index];
  (next ? next.start : editor.add).focus();
}

function createDayEditor(day: number, existing: BusinessHour[]): DayEditor {
  const dayName = DAY_LABELS[day];
  const openId = `hours-${day}-open`;
  const open = h('input', { type: 'checkbox', id: openId });
  open.checked = existing.length > 0;
  const toggleState = h('span', { class: 'hours__toggle-state' }, open.checked ? 'Abierto' : 'Cerrado');
  const intervals = h('div', { class: 'hours__intervals' });
  const copy = h(
    'button',
    {
      class: 'btn btn--link hours__copy',
      type: 'button',
      'aria-label': `Copiar horario de ${dayName} a otros días`,
    },
    'Copiar a…',
  );
  const add = h(
    'button',
    {
      class: 'btn btn--link hours__add',
      type: 'button',
      'aria-label': `Agregar turno de ${dayName}`,
    },
    'Agregar turno',
  );
  const error = h('p', { class: 'hours__day-error', id: `hours-${day}-error` });
  error.hidden = true;
  const fieldset = h('fieldset', { class: 'hours__day' });
  fieldset.dataset.day = String(day);
  fieldset.append(
    h('legend', {}, dayName),
    h(
      'div',
      { class: 'hours__day-header' },
      h(
        'div',
        { class: 'checkbox-field hours__toggle' },
        open,
        h('label', { for: openId }, 'Abierto'),
      ),
      toggleState,
      h('div', { class: 'hours__day-actions' }, copy, add),
    ),
    error,
    intervals,
  );

  const state: DayEditor = { day, fieldset, open, toggleState, intervals, add, copy, error, rows: [] };

  open.addEventListener('change', () => syncOpen(state));
  add.addEventListener('click', () => {
    if (!state.open.checked) return;
    appendRow(state).start.focus();
  });

  for (const hour of existing) {
    appendRow(state, { opens_at: hour.opens_at, closes_at: hour.closes_at });
  }
  syncOpen(state);

  return state;
}

function readDay(editor: DayEditor): HoursDayInput {
  return {
    day: editor.day,
    open: editor.open.checked,
    rows: editor.rows.map((row) => ({
      opens_at: row.start.value,
      closes_at: row.end.value,
    })),
  };
}

function cloneModel(model: HoursDayInput[]): HoursDayInput[] {
  return model.map((day) => ({
    day: day.day,
    open: day.open,
    rows: day.rows.map((row) => ({ opens_at: row.opens_at, closes_at: row.closes_at })),
  }));
}

function serializeModel(model: HoursDayInput[]): string {
  return JSON.stringify(
    model.map((day) => ({
      day: day.day,
      open: day.open,
      rows: day.rows.map((row) => [row.opens_at, row.closes_at]),
    })),
  );
}

function clearRows(editor: DayEditor): void {
  for (const row of editor.rows) row.el.remove();
  editor.rows = [];
}

function formatDaySchedule(day: HoursDayInput): string {
  return day.rows.map((row) => `${row.opens_at}–${row.closes_at}`).join(' · ');
}

function formatDayState(day: HoursDayInput): string {
  if (!day.open) return 'Cerrado';
  if (day.rows.length === 0) return 'Abierto, sin turnos';
  if (!isCopyableDay(day)) return 'Abierto, turnos incompletos';
  return formatDaySchedule(day);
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
  const section = h('section', { class: 'card hours' });
  section.append(
    h('h3', { class: 'hours__title' }, 'Horarios de atención'),
    h('p', { class: 'empty' }, 'Cargando…'),
  );
  root.append(section);

  let hours: BusinessHour[];
  try {
    hours = await loadBusinessHours(supabase, businessId);
  } catch (error) {
    console.error('[admin:hours-load]', error);
    if (!section.isConnected) return;
    section.replaceChildren(
      h('h3', { class: 'hours__title' }, 'Horarios de atención'),
      h('p', { class: 'form__error', role: 'alert' }, 'No se pudieron cargar los horarios. Recargá la página.'),
    );
    return;
  }
  if (!section.isConnected) return;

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
  const editorByDay = new Map(editors.map((editor) => [editor.day, editor]));

  const hoursForm = h('form');
  const status = h('p', { class: 'form__status', role: 'status' });
  status.hidden = true;
  const save = h('button', { class: 'btn btn--primary', type: 'submit' }, 'Guardar horarios');
  const discard = h(
    'button',
    { class: 'btn btn--ghost', type: 'button' },
    'Descartar cambios',
  );
  const startedEmpty = hours.length === 0;
  const startHint = h(
    'p',
    { class: 'hours__hint hours__hint--start' },
    'Marcá los días que abrís y agregá al menos un turno.',
  );
  const allClosedNotice = h(
    'p',
    { class: 'hours__notice', role: 'status' },
    'Todos los días están cerrados: la sección de horarios no se publica en el sitio.',
  );

  function updateNotices(): void {
    const allClosed = editors.every((editor) => !editor.open.checked);
    allClosedNotice.hidden = !allClosed;
    startHint.hidden = !(startedEmpty && allClosed);
  }

  let statusKind: StatusKind = 'idle';
  let busy = false;
  let savedModel = cloneModel(editors.map(readDay));
  let snapshot = serializeModel(savedModel);
  ctx.setDirty(false);

  function renderStatus(kind: StatusKind): void {
    statusKind = kind;
    if (kind === 'idle') {
      status.hidden = true;
      status.textContent = '';
      return;
    }
    status.hidden = false;
    status.textContent =
      kind === 'dirty' ? 'Cambios sin guardar' : kind === 'saving' ? 'Guardando…' : 'Horarios guardados.';
  }

  function setBusy(value: boolean): void {
    busy = value;
    if (value) hoursForm.setAttribute('aria-busy', 'true');
    else hoursForm.removeAttribute('aria-busy');
    syncControls();
  }

  function readModel(): HoursDayInput[] {
    return editors.map(readDay);
  }

  function isDirty(): boolean {
    return serializeModel(readModel()) !== snapshot;
  }

  function updateDirtyState(): void {
    const dirty = isDirty();
    if (section.isConnected) ctx.setDirty(dirty);
    if (busy) return;
    if (dirty) renderStatus('dirty');
    else if (statusKind === 'dirty' || statusKind === 'saving') renderStatus('idle');
    syncControls();
  }

  function normalizeClosedDays(): void {
    for (const editor of editors) {
      if (!editor.open.checked) clearRows(editor);
    }
  }

  function applyModel(model: HoursDayInput[]): void {
    for (const editor of editors) {
      const day = model.find((current) => current.day === editor.day);
      if (!day) continue;
      editor.open.checked = day.open;
      clearRows(editor);
      for (const row of day.rows) {
        appendRow(editor, { opens_at: row.opens_at, closes_at: row.closes_at });
      }
      syncOpen(editor);
    }
    updateNotices();
  }

  function syncControls(): void {
    for (const editor of editors) {
      const isOpen = editor.open.checked;
      editor.open.disabled = busy;
      editor.add.disabled = busy || !isOpen;
      editor.copy.disabled = busy || !(isOpen && isCopyableDay(readDay(editor)));
      for (const row of editor.rows) {
        row.start.disabled = busy || !isOpen;
        row.end.disabled = busy || !isOpen;
        row.remove.disabled = busy || !isOpen;
      }
    }
    save.disabled = busy || !isDirty();
    discard.disabled = busy || !isDirty();
  }

  function clearDayValidation(day: number): void {
    const editor = editorByDay.get(day);
    if (!editor) return;
    editor.error.textContent = '';
    editor.error.hidden = true;
    for (const row of editor.rows) {
      row.el.classList.remove('hours__interval--invalid');
      row.start.removeAttribute('aria-invalid');
      row.start.removeAttribute('aria-describedby');
      row.end.removeAttribute('aria-invalid');
      row.end.removeAttribute('aria-describedby');
    }
  }

  function clearAllDayValidation(): void {
    for (const editor of editors) clearDayValidation(editor.day);
  }

  function renderValidation(result: HoursValidationResult, focus: boolean): void {
    clearAllDayValidation();
    if (result.valid) {
      clearFormError(hoursForm);
      return;
    }

    for (const dayResult of result.days) {
      if (dayResult.messages.length === 0) continue;
      const editor = editorByDay.get(dayResult.day);
      if (!editor) continue;
      editor.error.textContent = dayResult.messages.join(' ');
      editor.error.hidden = false;
      for (const rowResult of dayResult.rows) {
        if (rowResult.messages.length === 0 && rowResult.invalidFields.length === 0) continue;
        const row = editor.rows[rowResult.index];
        if (!row) continue;
        row.el.classList.add('hours__interval--invalid');
        if (rowResult.invalidFields.includes('opens_at')) row.start.setAttribute('aria-invalid', 'true');
        if (rowResult.invalidFields.includes('closes_at')) row.end.setAttribute('aria-invalid', 'true');
      }
      for (const row of editor.rows) {
        row.start.setAttribute('aria-describedby', `hours-${editor.day}-error`);
        row.end.setAttribute('aria-describedby', `hours-${editor.day}-error`);
      }
    }

    showFormError(
      hoursForm,
      'Revisá los horarios marcados. ' +
        Array.from(new Set(result.days.flatMap((day) => day.messages))).join(' '),
    );

    if (!focus || !result.firstInvalid) return;
    const editor = editorByDay.get(result.firstInvalid.day);
    if (!editor) return;
    if (result.firstInvalid.row === null) {
      editor.add.focus();
      return;
    }
    const row = editor.rows[result.firstInvalid.row];
    if (!row) return;
    (result.firstInvalid.field === 'closes_at' ? row.end : row.start).focus();
  }

  function applyCopy(source: DayEditor, destinations: number[]): void {
    const sourceDay = readDay(source);
    for (const day of destinations) {
      if (day === source.day) continue;
      const editor = editorByDay.get(day);
      if (!editor) continue;
      editor.open.checked = true;
      clearRows(editor);
      for (const row of sourceDay.rows) {
        appendRow(editor, { opens_at: row.opens_at, closes_at: row.closes_at });
      }
      syncOpen(editor);
    }
    updateNotices();
    updateDirtyState();
    clearFormError(hoursForm);
    syncControls();
    renderValidation(validateHours(readModel()), false);
  }

  function openCopyDialog(source: DayEditor): void {
    const sourceDay = readDay(source);
    const destinationDays = DAY_DISPLAY_ORDER.filter((day) => day !== source.day);
    const dialogForm = h('form', { class: 'hours__copy-form' });
    const checkboxes = new Map<number, HTMLInputElement>();

    const summary = h(
      'p',
      { class: 'hours__copy-summary' },
      `Origen: ${DAY_LABELS[source.day]} · ${formatDaySchedule(sourceDay)}`,
    );
    const allId = 'hours-copy-all';
    const all = h('input', { type: 'checkbox', id: allId });
    const allField = h(
      'div',
      { class: 'checkbox-field' },
      all,
      h('label', { for: allId }, 'Seleccionar todos'),
    );
    const daysFieldset = h(
      'fieldset',
      { class: 'hours__copy-days' },
      h('legend', {}, 'Días de destino'),
    );
    for (const day of destinationDays) {
      const id = `hours-copy-${day}`;
      const checkbox = h('input', { type: 'checkbox', id });
      const editor = editorByDay.get(day);
      const state = h(
        'span',
        { class: 'hours__copy-state' },
        editor ? formatDayState(readDay(editor)) : '',
      );
      daysFieldset.append(
        h(
          'div',
          { class: 'checkbox-field hours__copy-day' },
          checkbox,
          h('label', { for: id }, `${DAY_LABELS[day]} — `, state),
        ),
      );
      checkboxes.set(day, checkbox);
    }
    const note = h(
      'p',
      { class: 'hours__copy-note' },
      'Los días con horarios se reemplazan.',
    );
    const submit = h(
      'button',
      { class: 'btn btn--primary', type: 'submit' },
      'Copiar a 0 días',
    );
    submit.disabled = true;
    const actions = h('div', { class: 'button-group hours__copy-actions' }, submit);

    function selectedDays(): number[] {
      return destinationDays.filter((day) => checkboxes.get(day)?.checked === true);
    }

    function updateSelection(): void {
      const selected = selectedDays();
      submit.disabled = selected.length === 0;
      submit.textContent = `Copiar a ${selected.length} día${selected.length === 1 ? '' : 's'}`;
      all.checked = selected.length === destinationDays.length;
      all.indeterminate = selected.length > 0 && selected.length < destinationDays.length;
    }

    all.addEventListener('change', () => {
      for (const checkbox of checkboxes.values()) checkbox.checked = all.checked;
      updateSelection();
    });
    for (const checkbox of checkboxes.values()) {
      checkbox.addEventListener('change', updateSelection);
    }

    dialogForm.append(summary, allField, daysFieldset, note, actions);
    dialogForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const selected = selectedDays();
      if (selected.length === 0) return;
      applyCopy(source, selected);
      dialog.close();
    });

    const dialog = showFormDialog(`Copiar horario de ${DAY_LABELS[source.day]}`, dialogForm);
    dialog.setAttribute('aria-label', `Copiar horario de ${DAY_LABELS[source.day]}`);
    dialog.addEventListener('close', () => {
      if (source.copy.isConnected) source.copy.focus();
    });
  }

  hoursForm.append(formErrorMessage());
  for (const editor of editors) hoursForm.append(editor.fieldset);
  const saveActions = h('div', { class: 'hours__save-actions' }, discard, save, status);
  hoursForm.append(h('div', { class: 'hours__save-bar' }, saveActions));

  function handleEdit(event: Event): void {
    if (event.target instanceof Element) {
      const fieldset = event.target.closest<HTMLElement>('.hours__day');
      if (fieldset?.dataset.day !== undefined) clearDayValidation(Number(fieldset.dataset.day));
    }
    clearFormError(hoursForm);
    updateDirtyState();
    syncControls();
  }

  function handleRowAction(event: Event): void {
    if (!(event.target instanceof Element)) return;
    const action = event.target.closest<HTMLButtonElement>('.hours__add, .hours__remove');
    if (!action) return;
    const fieldset = action.closest<HTMLElement>('.hours__day');
    if (fieldset?.dataset.day === undefined) return;
    const editor = editorByDay.get(Number(fieldset.dataset.day));
    if (!editor) return;
    if (action.classList.contains('hours__remove')) {
      const row = editor.rows.find((current) => current.remove === action);
      if (row) removeRow(editor, row);
    }
    clearDayValidation(editor.day);
    clearFormError(hoursForm);
    updateDirtyState();
    syncControls();
  }

  hoursForm.addEventListener('input', handleEdit);
  hoursForm.addEventListener('change', handleEdit);
  hoursForm.addEventListener('click', handleRowAction);
  hoursForm.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('.hours__copy');
    if (!button) return;
    const fieldset = button.closest<HTMLElement>('.hours__day');
    const editor = editorByDay.get(Number(fieldset?.dataset.day));
    if (editor) openCopyDialog(editor);
  });
  hoursForm.addEventListener('change', (event) => {
    if (event.target instanceof HTMLInputElement && event.target.closest('.hours__toggle')) {
      updateNotices();
    }
  });
  discard.addEventListener('click', () => {
    if (busy || !isDirty()) return;
    if (!window.confirm('¿Descartar los cambios sin guardar?')) return;
    applyModel(savedModel);
    clearAllDayValidation();
    clearFormError(hoursForm);
    renderStatus('idle');
    updateDirtyState();
    ctx.setDirty(false);
    syncControls();
  });
  syncControls();

  function buildPayload(model: HoursDayInput[]): BusinessHourInput[] {
    const payload: BusinessHourInput[] = [];
    for (const day of model) {
      if (!day.open) continue;
      for (const row of day.rows) {
        payload.push({
          day_of_week: day.day,
          opens_at: row.opens_at,
          closes_at: row.closes_at,
        });
      }
    }
    return payload;
  }

  hoursForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !isDirty()) return;
    clearFormError(hoursForm);
    const model = readModel();
    const result = validateHours(model);
    renderValidation(result, true);
    if (!result.valid) return;
    const payload = buildPayload(model);

    setBusy(true);
    renderStatus('saving');
    try {
      const { error } = await supabase.rpc('save_business_hours', {
        p_business_id: businessId,
        p_hours: payload,
      });
      if (error) throw error;
      if (!hoursForm.isConnected) return;
      normalizeClosedDays();
      savedModel = cloneModel(readModel());
      snapshot = serializeModel(savedModel);
      ctx.setDirty(false);
      setBusy(false);
      clearFormError(hoursForm);
      renderStatus('saved');
      syncControls();
    } catch (error) {
      if (!hoursForm.isConnected) return;
      console.error('[admin:hours-save]', error);
      const message = classifyError(error).code === 'P0001' ? rpcMessage(error) : formatError(error);
      setBusy(false);
      updateDirtyState();
      ctx.setDirty(true);
      showFormError(hoursForm, message);
    }
  });

  section.replaceChildren(
    h('h3', { class: 'hours__title' }, 'Horarios de atención'),
    h(
      'p',
      { class: 'hours__hint' },
      'Se publican en el pie del sitio. Los días sin turnos se muestran como cerrados; si todos están cerrados, la sección no se publica.',
    ),
    startHint,
    allClosedNotice,
    hoursForm,
  );
  updateNotices();
  renderStatus('idle');
}

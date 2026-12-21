import { h, message } from './ui';
import { TEXT_MAXLENGTH, TEXTAREA_MAXLENGTH } from './limits';
import { createIcon, check } from '@carta/ui/icons';

let fieldCounter = 0;

function nextId(name: string): string {
  fieldCounter += 1;
  return `${name}-${fieldCounter}`;
}

// Mostrar/ocultar contraseña preservando el valor autocompletado y la
// posición del caret: cambiar type puede descartar el autofill del
// navegador y la selección, por eso se restauran explícitamente.
export function wirePasswordToggle(input: HTMLInputElement, button: HTMLButtonElement): void {
  button.addEventListener('click', () => {
    const visible = input.type === 'password';
    const value = input.value;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.type = visible ? 'text' : 'password';
    if (input.value !== value) input.value = value;
    button.textContent = visible ? 'Ocultar' : 'Mostrar';
    button.setAttribute('aria-pressed', String(visible));
    if (start !== null && end !== null) input.setSelectionRange(start, end);
  });
}

// Guía de formato opcional entre el label y el control. El id del control es
// requisito para asociarla (aria-describedby = `${control.id}-hint`).
function appendLabelAndControl(
  field: HTMLElement,
  label: HTMLElement,
  control: HTMLElement,
  hint?: string,
): void {
  if (hint === undefined) {
    field.append(label, control);
    return;
  }
  if (!control.id) {
    console.warn('[admin:form-hint] El control no tiene id; el hint queda sin aria-describedby.');
  }
  const hintEl = h('p', { class: 'hint' }, hint);
  if (control.id) {
    hintEl.id = `${control.id}-hint`;
    control.setAttribute('aria-describedby', hintEl.id);
  }
  field.append(label, hintEl, control);
}

export function labeledField(labelText: string, control: HTMLElement, hint?: string): HTMLElement {
  const field = h('div', { class: 'field' });
  const label = h('label', { class: 'field__label', for: control.id }, labelText);
  // Indicador de obligatorio: el atributo required ya lo anuncia a los
  // lectores de pantalla; el asterisco (aria-hidden) es redundancia visual,
  // explicada por la leyenda al inicio de cada formulario (W3C H90).
  if ((control as HTMLInputElement | HTMLSelectElement).required === true) {
    label.append(h('span', { class: 'field__required', 'aria-hidden': 'true' }, '*'));
  }
  appendLabelAndControl(field, label, control, hint);
  return field;
}

export function labeledBlock(labelText: string, control: HTMLElement, hint?: string): HTMLElement {
  const field = h('div', { class: 'field' });
  appendLabelAndControl(field, h('span', { class: 'field__label' }, labelText), control, hint);
  return field;
}

export function textInput(
  name: string,
  value?: string | null,
  type: 'text' | 'password' | 'tel' = 'text',
  maxLength: number = TEXT_MAXLENGTH,
): HTMLInputElement {
  const input = h('input', { class: 'field__input', type, name, id: nextId(name) });
  input.value = value ?? '';
  input.maxLength = maxLength;
  return input;
}

export function numberInput(
  name: string,
  value?: number | null,
  min?: number,
  step = 'any',
  max?: number,
): HTMLInputElement {
  const input = h('input', { class: 'field__input', type: 'number', name, id: nextId(name), step });
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  if (value !== null && value !== undefined) input.value = String(value);
  return input;
}

export function textareaInput(
  name: string,
  value?: string | null,
  maxLength: number = TEXTAREA_MAXLENGTH,
): HTMLTextAreaElement {
  const input = h('textarea', { class: 'field__input', name, id: nextId(name), rows: '3' });
  input.value = value ?? '';
  input.maxLength = maxLength;
  return input;
}

export function checkboxField(name: string, label: string, checked: boolean): HTMLElement {
  const id = nextId(name);
  const input = h('input', { type: 'checkbox', name, id });
  input.checked = checked;
  const wrap = h('div', { class: 'checkbox-field' });
  wrap.append(input, h('label', { for: id }, label));
  return wrap;
}

export function checkboxGroup(
  name: string,
  options: { value: string; label: string }[],
  selected: string[],
): HTMLElement {
  const wrap = h('div', { class: 'tag-options' });
  const selectedSet = new Set(selected);
  for (const option of options) {
    const id = nextId(`${name}-${option.value}`);
    const input = h('input', { type: 'checkbox', name, value: option.value, id });
    input.checked = selectedSet.has(option.value);
    const item = h('div', { class: 'checkbox-field' }, input, h('label', { for: id }, option.label));
    wrap.append(item);
  }
  return wrap;
}

export interface SelectOption {
  value: string;
  label: string;
  productGroup?: string;
}

export function selectField(
  name: string,
  options: SelectOption[],
  value?: string | null,
): HTMLSelectElement {
  const select = h('select', { class: 'field__input', name, id: nextId(name) });
  let currentGroup: string | null = null;
  let currentOptgroup: HTMLOptGroupElement | null = null;
  for (const option of options) {
    const element = h('option', { value: option.value }, option.label);
    if (option.productGroup) {
      if (option.productGroup !== currentGroup || !currentOptgroup) {
        currentOptgroup = h('optgroup', { label: option.productGroup });
        select.append(currentOptgroup);
        currentGroup = option.productGroup;
      }
      currentOptgroup.append(element);
    } else {
      select.append(element);
      currentGroup = null;
      currentOptgroup = null;
    }
  }
  if (value !== null && value !== undefined) select.value = value;
  return select;
}

export function formActions(submitLabel = 'Guardar', cancelLabel = 'Cancelar'): HTMLElement {
  const wrap = h('div', { class: 'button-group' });
  wrap.append(
    h(
      'button',
      { class: 'btn btn--primary', type: 'submit' },
      createIcon(check),
      h('span', {}, submitLabel),
    ),
    h('button', { class: 'btn btn--ghost', type: 'button', 'data-cancel': '' }, cancelLabel),
  );
  return wrap;
}

export function formErrorMessage(): HTMLDivElement {
  const el = message('error');
  el.hidden = true;
  return el;
}

export function showFormError(form: HTMLFormElement, message: string): void {
  const el = form.querySelector('.message--error');
  if (!(el instanceof HTMLElement)) return;
  const text = el.querySelector('.message__text');
  if (text) text.textContent = message;
  el.hidden = false;
}

export function clearFormError(form: HTMLFormElement): void {
  const el = form.querySelector('.message--error');
  if (el instanceof HTMLElement) el.hidden = true;
}

function namedControl(form: HTMLFormElement, name: string): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null {
  const el = form.elements.namedItem(name);
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    return el;
  }
  return null;
}

export function readString(form: HTMLFormElement, name: string): string {
  return namedControl(form, name)?.value.trim() ?? '';
}

// Igual que readString, pero sin recortar: para contraseñas, donde los
// espacios al inicio o al final son parte del valor (recortarlos rompe el
// login o guarda una contraseña distinta a la escrita).
export function readRawString(form: HTMLFormElement, name: string): string {
  return namedControl(form, name)?.value ?? '';
}

export function readOptionalString(form: HTMLFormElement, name: string): string | null {
  const value = readString(form, name);
  return value === '' ? null : value;
}

export function readOptionalNumber(form: HTMLFormElement, name: string): number | null {
  const value = readString(form, name);
  if (value === '') return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function readNumber(form: HTMLFormElement, name: string): number {
  return Number(readString(form, name));
}

export function readId(form: HTMLFormElement, name: string): number | null {
  const value = readString(form, name);
  if (value === '') return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function readBoolean(form: HTMLFormElement, name: string): boolean {
  const el = form.elements.namedItem(name);
  return el instanceof HTMLInputElement ? el.checked : false;
}

export function readState(form: HTMLFormElement): { is_active: boolean; is_available: boolean } {
  const isActive = readBoolean(form, 'is_active');
  return {
    is_active: isActive,
    is_available: isActive ? readBoolean(form, 'is_available') : false,
  };
}

export function bindActiveAvailability(form: HTMLFormElement): void {
  const active = form.elements.namedItem('is_active');
  const available = form.elements.namedItem('is_available');
  if (!(active instanceof HTMLInputElement) || !(available instanceof HTMLInputElement)) return;

  function sync(): void {
    if (!(active instanceof HTMLInputElement) || !(available instanceof HTMLInputElement)) return;
    if (active.checked) {
      available.disabled = false;
      return;
    }
    available.checked = false;
    available.disabled = true;
  }

  active.addEventListener('change', sync);
  sync();
}

export function readValues(form: HTMLFormElement, name: string): string[] {
  const inputs = form.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`);
  return Array.from(inputs)
    .filter((input) => input.checked)
    .map((input) => input.value);
}

/** Serializa los campos con nombre del form para comparar snapshots
    (dirty tracking). Quedan fuera los inputs sin name (p.ej. el file
    de ImageField) y los campos disabled o sin marcar. */
export function readFormSnapshot(form: HTMLFormElement): string {
  return JSON.stringify(
    Array.from(new FormData(form), ([key, value]) => [key, String(value)]),
  );
}

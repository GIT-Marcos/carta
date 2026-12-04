import { h, clear, message, showMessage } from './ui';
import {
  textInput,
  formErrorMessage,
  showFormError,
  clearFormError,
  readString,
} from './form';
import { changePassword, authErrorMessage, PASSWORD_MIN_LENGTH } from './auth';
import type { AppContext } from './types';
import { createIcon, check } from '@carta/ui/icons';

interface ToggleableInput {
  field: HTMLElement;
  input: HTMLInputElement;
  toggle: HTMLButtonElement;
}

function passwordWithToggle(
  labelText: string,
  name: string,
  autocomplete: 'current-password' | 'new-password',
): ToggleableInput {
  const input = textInput(name, '', 'password');
  input.required = true;
  input.autocomplete = autocomplete;

  const toggle = h(
    'button',
    { class: 'btn btn--link', type: 'button', 'aria-pressed': 'false' },
    'Mostrar',
  );
  toggle.addEventListener('click', () => {
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    toggle.textContent = visible ? 'Ocultar' : 'Mostrar';
    toggle.setAttribute('aria-pressed', String(visible));
  });

  const row = h('div', { class: 'field__row' }, input, toggle);
  const field = h('div', { class: 'field' });
  field.append(h('label', { class: 'field__label', for: input.id }, labelText), row);
  return { field, input, toggle };
}

export async function mountAccount(root: HTMLElement, _ctx: AppContext): Promise<void> {
  clear(root);

  const header = h('div', { class: 'section__header' });
  header.append(h('h2', { class: 'section__title' }, 'Cuenta'));

  const form = h('form', {});
  const current = passwordWithToggle('Contraseña actual', 'current', 'current-password');
  const newPassword = passwordWithToggle('Nueva contraseña', 'new', 'new-password');
  newPassword.input.minLength = PASSWORD_MIN_LENGTH;
  const confirmation = passwordWithToggle('Confirmar contraseña', 'confirmation', 'new-password');
  confirmation.input.minLength = PASSWORD_MIN_LENGTH;
  const fields = [current, newPassword, confirmation];

  const status = message('success');
  status.hidden = true;

  form.append(
    formErrorMessage(),
    current.field,
    newPassword.field,
    confirmation.field,
    h(
      'button',
      { class: 'btn btn--primary', type: 'submit' },
      createIcon(check),
      h('span', {}, 'Cambiar contraseña'),
    ),
    status,
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormError(form);
    status.hidden = true;

    const currentPassword = readString(form, 'current');
    const password = readString(form, 'new');
    if (password !== readString(form, 'confirmation')) {
      showFormError(form, 'Las contraseñas no coinciden.');
      return;
    }

    try {
      await changePassword(currentPassword, password);
      for (const { input, toggle } of fields) {
        input.value = '';
        input.type = 'password';
        toggle.textContent = 'Mostrar';
        toggle.setAttribute('aria-pressed', 'false');
      }
      showMessage(status, 'Contraseña actualizada. Tus otras sesiones se cerraron.');
    } catch (error) {
      showFormError(form, authErrorMessage(error));
    }
  });

  const card = h('section', { class: 'card' });
  card.append(
    h('h3', { class: 'section__title' }, 'Cambiar contraseña'),
    h(
      'p',
      { class: 'hint' },
      `Mínimo ${PASSWORD_MIN_LENGTH} caracteres. Al cambiarla se cerrarán tus otras sesiones.`,
    ),
    form,
  );

  root.append(header, card);
}

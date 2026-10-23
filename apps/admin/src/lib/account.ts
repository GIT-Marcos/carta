import { h, clear } from './ui';
import {
  labeledField,
  textInput,
  formErrorMessage,
  showFormError,
  clearFormError,
  readString,
} from './form';
import { changePassword, authErrorMessage, PASSWORD_MIN_LENGTH } from './auth';
import type { AppContext } from './types';

export async function mountAccount(root: HTMLElement, _ctx: AppContext): Promise<void> {
  clear(root);

  const header = h('div', { class: 'section__header' });
  header.append(h('h2', { class: 'section__title' }, 'Cuenta'));

  const form = h('form', { class: 'modal__form' });
  const current = textInput('current', '', 'password');
  current.required = true;
  current.autocomplete = 'current-password';
  const newPassword = textInput('new', '', 'password');
  newPassword.required = true;
  newPassword.autocomplete = 'new-password';
  newPassword.minLength = PASSWORD_MIN_LENGTH;
  const confirmation = textInput('confirmation', '', 'password');
  confirmation.required = true;
  confirmation.autocomplete = 'new-password';
  confirmation.minLength = PASSWORD_MIN_LENGTH;
  const status = h('p', { class: 'form__status', role: 'status' });
  status.hidden = true;

  form.append(
    formErrorMessage(),
    labeledField('Contraseña actual', current),
    labeledField('Nueva contraseña', newPassword),
    labeledField('Confirmar contraseña', confirmation),
    h('button', { class: 'btn btn--primary', type: 'submit' }, 'Cambiar contraseña'),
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
      current.value = '';
      newPassword.value = '';
      confirmation.value = '';
      status.textContent = 'Contraseña actualizada. Tus otras sesiones se cerraron.';
      status.hidden = false;
    } catch (error) {
      showFormError(form, authErrorMessage(error));
    }
  });

  root.append(header, h('div', { class: 'card' }, form));
}

import '@/components/ImageField';
import { supabase } from './supabase';
import { formatError } from './errors';
import { h, clear, imageField } from './ui';
import { mountBusinessHours } from './hours';
import {
  labeledField,
  labeledBlock,
  textInput,
  formErrorMessage,
  showFormError,
  clearFormError,
  readString,
  readOptionalString,
} from './form';
import type { AppContext } from './types';

export async function mountBusiness(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  clear(root);

  const header = h('div', { class: 'section__header' });
  header.append(h('h2', { class: 'section__title' }, 'Datos del negocio'));

  const form = h('form', { class: 'modal__form' });
  const name = textInput('name', ctx.business.name);
  name.required = true;
  const status = h('p', { class: 'form__status', role: 'status' });
  status.hidden = true;

  form.append(
    formErrorMessage(),
    labeledField('Nombre', name),
    labeledField('WhatsApp', textInput('whatsapp', ctx.business.whatsapp)),
    labeledField('Instagram', textInput('instagram', ctx.business.instagram)),
    labeledField('Dirección', textInput('address', ctx.business.address)),
    labeledField('Localidad', textInput('locality', ctx.business.locality)),
    labeledBlock('Logo', imageField('business', businessId, businessId, ctx.business.logo_path, ctx.business.name)),
    h('button', { class: 'btn btn--primary', type: 'submit' }, 'Guardar'),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormError(form);
    status.hidden = true;
    const payload = {
      name: readString(form, 'name'),
      whatsapp: readOptionalString(form, 'whatsapp'),
      instagram: readOptionalString(form, 'instagram'),
      address: readOptionalString(form, 'address'),
      locality: readOptionalString(form, 'locality'),
    };
    try {
      const { error } = await supabase.from('businesses').update(payload).eq('id', businessId);
      if (error) throw error;
      ctx.business.name = payload.name;
      ctx.business.whatsapp = payload.whatsapp;
      ctx.business.instagram = payload.instagram;
      ctx.business.address = payload.address;
      ctx.business.locality = payload.locality;
      ctx.updateBusinessName(payload.name);
      status.textContent = 'Guardado.';
      status.hidden = false;
    } catch (error) {
      console.error('[admin:business-save]', error);
      showFormError(form, formatError(error));
    }
  });

  root.append(header, h('div', { class: 'card' }, form));
  await mountBusinessHours(root, ctx);
}

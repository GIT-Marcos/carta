import '@/components/ImageField';
import { supabase } from './supabase';
import { formatError } from './errors';
import { h, clear, imageField, message, showMessage } from './ui';
import { mountBusinessHours } from './hours';
import {
  labeledField,
  labeledBlock,
  textInput,
  checkboxField,
  numberInput,
  formErrorMessage,
  showFormError,
  clearFormError,
  readString,
  readOptionalString,
  readOptionalNumber,
  readBoolean,
} from './form';
import type { AppContext } from './types';
import { createIcon, check } from '@carta/ui/icons';

export async function mountBusiness(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  clear(root);

  const header = h('div', { class: 'section__header' });
  header.append(h('h2', { class: 'section__title' }, 'Datos del negocio'));

  const form = h('form', {});
  const name = textInput('name', ctx.business.name);
  name.required = true;
  const status = message('success');
  status.hidden = true;

  form.append(
    formErrorMessage(),
    h('p', { class: 'hint' }, 'Los campos con * son obligatorios.'),
    labeledField('Nombre', name),
    labeledField('WhatsApp', textInput('whatsapp', ctx.business.whatsapp)),
    labeledField('Instagram', textInput('instagram', ctx.business.instagram)),
    labeledField('Dirección', textInput('address', ctx.business.address)),
    labeledField('Localidad', textInput('locality', ctx.business.locality)),
    labeledField('Costo de envío', numberInput('delivery_fee', ctx.business.delivery_fee, 0, '0.01')),
    checkboxField('delivery_fee_enabled', 'Mostrar costo de envío en el sitio', ctx.business.delivery_fee_enabled),
    labeledBlock('Logo', imageField('business', businessId, businessId, ctx.business.logo_path, ctx.business.name)),
    h(
      'div',
      { class: 'save-bar' },
      h(
        'button',
        { class: 'btn btn--primary', type: 'submit' },
        createIcon(check),
        h('span', {}, 'Guardar'),
      ),
    ),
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
      delivery_fee: readOptionalNumber(form, 'delivery_fee'),
      delivery_fee_enabled: readBoolean(form, 'delivery_fee_enabled'),
    };
    try {
      const { error } = await supabase.from('businesses').update(payload).eq('id', businessId);
      if (error) throw error;
      ctx.business.name = payload.name;
      ctx.business.whatsapp = payload.whatsapp;
      ctx.business.instagram = payload.instagram;
      ctx.business.address = payload.address;
      ctx.business.locality = payload.locality;
      ctx.business.delivery_fee = payload.delivery_fee;
      ctx.business.delivery_fee_enabled = payload.delivery_fee_enabled;
      ctx.updateBusinessName(payload.name);
      showMessage(status, 'Guardado.');
    } catch (error) {
      console.error('[admin:business-save]', error);
      showFormError(form, formatError(error));
    }
  });

  root.append(header, h('div', { class: 'card' }, form));
  await mountBusinessHours(root, ctx);
}

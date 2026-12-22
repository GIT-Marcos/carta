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
  readFormSnapshot,
} from './form';
import type { AppContext } from './types';
import { ADDRESS_MAXLENGTH, LOCALITY_MAXLENGTH } from './limits';
import { createIcon, check, store } from '@carta/ui/icons';

function normalizeWhatsapp(value: string | null): string | null {
  if (value === null) return null;
  const cleaned = value.replace(/[\s().-]/g, '');
  return cleaned === '' ? null : cleaned;
}

function normalizeInstagram(value: string | null): string | null {
  if (value === null) return null;
  const cleaned = value.replace(/^@/, '');
  return cleaned === '' ? null : cleaned;
}

export async function mountBusiness(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  clear(root);

  const container = h('div', { class: 'business' });
  const header = h('div', { class: 'section__header' });
  header.append(
    h(
      'div',
      { class: 'section__title-group' },
      createIcon(store),
      h('h2', { class: 'section__title' }, 'Negocio'),
    ),
  );

  const form = h('form', {});
  const name = textInput('name', ctx.business.name);
  name.required = true;
  name.setAttribute('autocomplete', 'off');

  const whatsapp = textInput('whatsapp', ctx.business.whatsapp, 'tel', 32);
  whatsapp.setAttribute('inputmode', 'tel');
  whatsapp.setAttribute('autocomplete', 'off');
  whatsapp.setAttribute('spellcheck', 'false');

  const instagram = textInput('instagram', ctx.business.instagram, 'text', 31);
  instagram.setAttribute('autocomplete', 'off');
  instagram.setAttribute('spellcheck', 'false');

  const deliveryFee = numberInput('delivery_fee', ctx.business.delivery_fee, 0, '0.01');

  const logo = imageField('business', businessId, businessId, ctx.business.logo_path, ctx.business.name);
  logo.id = 'business-logo';

  const nameField = labeledField('Nombre', name);
  nameField.classList.add('field--full');
  const addressField = labeledField(
    'Dirección',
    textInput('address', ctx.business.address, 'text', ADDRESS_MAXLENGTH),
  );
  addressField.classList.add('field--full');
  const logoField = labeledBlock('Logo', logo, 'Se guarda al subir la imagen, sin usar Guardar');
  logoField.classList.add('field--full');

  const deliveryCheck = checkboxField('delivery_fee_enabled', 'Ofrezco envío a domicilio', ctx.business.delivery_fee_enabled);
  const deliveryInput = deliveryCheck.querySelector('input');
  const deliveryRow = h('div', { class: 'field field--full' }, deliveryCheck);
  if (deliveryInput instanceof HTMLInputElement) {
    const deliveryHint = h(
      'p',
      { class: 'hint', id: `${deliveryInput.id}-hint` },
      'El cliente elige entre envío y retiro en el carrito',
    );
    deliveryInput.setAttribute('aria-describedby', deliveryHint.id);
    deliveryRow.append(deliveryHint);
    const syncDeliveryFee = (): void => {
      deliveryFee.disabled = !deliveryInput.checked;
    };
    deliveryInput.addEventListener('change', syncDeliveryFee);
    syncDeliveryFee();
  }

  const grid = h('div', { class: 'form-grid' });
  grid.append(
    nameField,
    labeledField('WhatsApp', whatsapp, 'Con código de país. Ej.: +54 9 11 2345 6789'),
    labeledField('Instagram', instagram, 'Usuario sin @'),
    addressField,
    deliveryRow,
    labeledField(
      'Localidad',
      textInput('locality', ctx.business.locality, 'text', LOCALITY_MAXLENGTH),
      'Ciudad o localidad; se muestra en el pie del sitio',
    ),
    labeledField('Costo de envío', deliveryFee, 'Se suma al total del carrito cuando el cliente elige envío'),
    logoField,
  );

  const status = message('success');
  status.hidden = true;

  form.append(
    formErrorMessage(),
    h('p', { class: 'hint' }, 'Los campos con * son obligatorios.'),
    grid,
    h(
      'div',
      { class: 'save-bar' },
      h(
        'button',
        { class: 'btn btn--primary', type: 'submit' },
        createIcon(check),
        h('span', {}, 'Guardar'),
      ),
      status,
    ),
  );

  let savedSnapshot = readFormSnapshot(form);
  const isDirty = (): boolean => readFormSnapshot(form) !== savedSnapshot;
  // El form de Negocio convive con horarios en la misma sección y ambos
  // escriben el mismo flag global. Desde acá solo se marca dirty: nunca
  // se escribe false desde un input, para no pisar el guard de horarios
  // (brief §2: horarios no se toca; ver Risks).
  const syncDirty = (): void => {
    if (isDirty()) ctx.setDirty(true);
  };
  form.addEventListener('input', syncDirty);
  form.addEventListener('change', syncDirty);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormError(form);
    status.hidden = true;
    const wasDirty = isDirty();
    const submittedSnapshot = readFormSnapshot(form);
    const deliveryEnabled = readBoolean(form, 'delivery_fee_enabled');
    const deliveryFeeValue = readOptionalNumber(form, 'delivery_fee');
    if (deliveryEnabled && deliveryFeeValue === null) {
      showFormError(form, 'Para ofrecer envío, cargá el costo.');
      deliveryFee.focus();
      return;
    }
    const payload = {
      name: readString(form, 'name'),
      whatsapp: normalizeWhatsapp(readOptionalString(form, 'whatsapp')),
      instagram: normalizeInstagram(readOptionalString(form, 'instagram')),
      address: readOptionalString(form, 'address'),
      locality: readOptionalString(form, 'locality'),
      delivery_fee: deliveryFeeValue,
      delivery_fee_enabled: deliveryEnabled,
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
      if (wasDirty) {
        savedSnapshot = submittedSnapshot;
        ctx.setDirty(isDirty());
      }
    } catch (error) {
      console.error('[admin:business-save]', error);
      showFormError(form, formatError(error));
    }
  });

  const card = h('section', { class: 'card' });
  card.append(
    h('header', { class: 'module__header' }, h('h3', { class: 'module__title' }, 'Datos del negocio')),
    form,
  );

  container.append(header, card);
  root.append(container);
  await mountBusinessHours(container, ctx);
}

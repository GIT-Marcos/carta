import { formatPrice } from '@pedidos/core';
import { formatError } from './errors';
import { checkboxField, numberInput, textInput } from './form';
import { supabase } from './supabase';
import { h, clear, confirmDelete, createTable } from './ui';
import { listVariants } from './variants';
import type { Product, Variant } from './types';

const PRESETS = ['Unidad', 'Docena', 'Chica', 'Mediana', 'Grande', 'Simple', 'Doble', '250 g', '500 g', '1 kg'];

export interface ProductPresentationsOptions {
  product: Product;
  businessId: number;
  onChanged: () => void | Promise<void>;
}

export async function mountProductPresentations(
  root: HTMLElement,
  options: ProductPresentationsOptions,
): Promise<void> {
  const { product, businessId, onChanged } = options;
  clear(root);

  let variants: Variant[] = [];
  let editingId: number | null = null;
  let focusEdit = false;
  let focusTable = false;
  let loadFailed = false;
  let busy = false;

  const header = h(
    'div',
    { class: 'section__header' },
    h('h3', { class: 'section__title' }, 'Presentaciones'),
  );
  const hint = h(
    'p',
    { class: 'form__status' },
    'Cada presentación es una forma vendible: Chica, 500 g, Docena…',
  );

  const newName = textInput('new-name', null);
  newName.dataset.field = 'new-name';
  newName.setAttribute('aria-label', 'Etiqueta de la nueva presentación');

  const newPrice = numberInput('new-price', null, 0, '1');
  newPrice.dataset.field = 'new-price';
  newPrice.setAttribute('aria-label', 'Precio de la nueva presentación');

  const newAvailableField = checkboxField('new-available', 'Disponible', true);
  const newAvailable = newAvailableField.querySelector('input');
  if (newAvailable) {
    newAvailable.dataset.field = 'new-available';
    newAvailable.setAttribute('aria-label', 'Nueva presentación disponible');
  }

  const chips = h('div', { class: 'preset-chips' });
  for (const preset of PRESETS) {
    const chip = h('button', { class: 'btn btn--ghost preset-chip', type: 'button' }, preset);
    chip.addEventListener('click', () => {
      newName.value = preset;
      newName.focus();
    });
    chips.append(chip);
  }

  const addButton = h('button', { class: 'btn btn--primary', type: 'button' }, 'Agregar');
  addButton.addEventListener('click', () => void addPresentation());

  const addRow = h(
    'div',
    { class: 'presentation-add' },
    newName,
    newPrice,
    newAvailableField,
    addButton,
  );

  const errorBox = h('p', { class: 'form__error', role: 'alert' });
  errorBox.hidden = true;

  const body = h('div', {});

  root.append(header, hint, chips, addRow, errorBox, body);

  function showError(message: string): void {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function clearError(): void {
    errorBox.textContent = '';
    errorBox.hidden = true;
  }

  async function reload(): Promise<boolean> {
    try {
      const all = await listVariants(businessId);
      variants = all.filter((variant) => variant.product_id === product.id);
      loadFailed = false;
      return true;
    } catch (error) {
      console.error('[admin:presentations-list]', error);
      loadFailed = true;
      showError(formatError(error));
      return false;
    }
  }

  function readRow(variant: Variant): HTMLElement[] {
    const label = h('div', { class: 'presentation-row' }, variant.name);
    if (!variant.is_active) {
      label.append(h('span', { class: 'state-badge state-badge--draft' }, 'Inactiva'));
    }

    const actions = h('div', { class: 'table__actions' });
    const edit = h(
      'button',
      {
        class: 'btn btn--link',
        type: 'button',
        'aria-label': `Editar presentación ${variant.name}`,
      },
      'Editar',
    );
    edit.addEventListener('click', () => {
      clearError();
      editingId = variant.id;
      focusEdit = true;
      renderBody();
    });
    const toggleLabel = variant.is_active ? 'Desactivar' : 'Activar';
    const toggle = h(
      'button',
      {
        class: 'btn btn--link',
        type: 'button',
        'aria-label': `${toggleLabel} presentación ${variant.name}`,
      },
      toggleLabel,
    );
    toggle.addEventListener('click', () => void togglePresentation(variant));
    const remove = h(
      'button',
      {
        class: 'btn btn--link btn--danger',
        type: 'button',
        'aria-label': `Borrar presentación ${variant.name}`,
      },
      'Borrar',
    );
    remove.addEventListener('click', () => void removePresentation(variant));
    actions.append(edit, toggle, remove);

    return [
      h('td', {}, label),
      h('td', {}, formatPrice(variant.price)),
      h('td', {}, variant.is_available ? 'Sí' : 'No'),
      h('td', {}, actions),
    ];
  }

  function editRow(variant: Variant): HTMLElement[] {
    const name = textInput('edit-name', variant.name);
    name.dataset.field = 'edit-name';
    name.setAttribute('aria-label', 'Etiqueta de la presentación');

    const price = numberInput('edit-price', variant.price, 0, '1');
    price.dataset.field = 'edit-price';
    price.setAttribute('aria-label', 'Precio de la presentación');

    const availableField = checkboxField('edit-available', 'Disponible', variant.is_available);
    const available = availableField.querySelector('input');
    if (available) {
      available.dataset.field = 'edit-available';
      available.setAttribute('aria-label', 'Presentación disponible');
      available.disabled = !variant.is_active;
    }

    const save = h('button', { class: 'btn btn--primary', type: 'button' }, 'Guardar');
    save.addEventListener('click', () => void saveEdit(variant, name, price, available));
    const cancel = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Cancelar');
    cancel.addEventListener('click', () => {
      editingId = null;
      clearError();
      focusTable = true;
      renderBody();
    });

    const editWrap = h(
      'div',
      { class: 'presentation-edit' },
      name,
      price,
      availableField,
      h('div', { class: 'table__actions' }, save, cancel),
    );

    return [h('td', { colspan: '4' }, editWrap)];
  }

  function renderBody(): void {
    if (loadFailed && variants.length === 0) return;
    clear(body);

    if (variants.length === 0) {
      body.append(
        h('p', { class: 'empty' }, 'Sin presentaciones. Agregá al menos una para poder publicar.'),
      );
      return;
    }

    const rows = variants.map((variant) =>
      editingId === variant.id ? editRow(variant) : readRow(variant),
    );
    body.append(
      h(
        'div',
        {
          class: 'table-wrap',
          role: 'region',
          'aria-label': 'Presentaciones',
          tabindex: '0',
        },
        createTable(['Etiqueta', 'Precio', 'Disponible', 'Acciones'], rows),
      ),
    );

    if (focusEdit) {
      const input = body.querySelector<HTMLInputElement>('[data-field="edit-name"]');
      input?.focus();
      focusEdit = false;
    } else if (focusTable) {
      const region = body.querySelector<HTMLElement>('.table-wrap');
      (region ?? newName).focus();
    }
    focusTable = false;
  }

  function validPrice(priceText: string): number | null {
    const value = Number(priceText);
    if (priceText === '' || !Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
      return null;
    }
    return value;
  }

  function invalidPriceMessage(): string {
    return 'El precio debe ser un número entero (sin centavos) y mayor o igual a 0.';
  }

  async function addPresentation(): Promise<void> {
    if (busy) return;
    clearError();

    const name = newName.value.trim();
    if (!name) {
      showError('La etiqueta de la presentación es obligatoria.');
      return;
    }

    const price = validPrice(newPrice.value.trim());
    if (price == null) {
      showError(invalidPriceMessage());
      return;
    }

    busy = true;
    try {
      const { error } = await supabase.from('variants').insert({
        business_id: businessId,
        product_id: product.id,
        name,
        price,
        is_active: true,
        is_available: newAvailable?.checked ?? true,
      });
      if (error) throw error;

      newName.value = '';
      newPrice.value = '';
      if (newAvailable) newAvailable.checked = true;

      if (!(await reload())) {
        await onChanged();
        return;
      }
      renderBody();
      await onChanged();
    } catch (error) {
      console.error('[admin:presentation-save]', error);
      showError(formatError(error, 'presentation-save'));
    } finally {
      busy = false;
    }
  }

  async function saveEdit(
    variant: Variant,
    nameInput: HTMLInputElement,
    priceInput: HTMLInputElement,
    availableInput: HTMLInputElement | null,
  ): Promise<void> {
    if (busy) return;
    clearError();

    const name = nameInput.value.trim();
    if (!name) {
      showError('La etiqueta de la presentación es obligatoria.');
      return;
    }

    const price = validPrice(priceInput.value.trim());
    if (price == null) {
      showError(invalidPriceMessage());
      return;
    }

    busy = true;
    try {
      const { error } = await supabase
        .from('variants')
        .update({
          name,
          price,
          is_available: variant.is_active ? (availableInput?.checked ?? false) : false,
        })
        .eq('id', variant.id)
        .eq('business_id', businessId);
      if (error) throw error;

      editingId = null;
      if (!(await reload())) {
        await onChanged();
        return;
      }
      focusTable = true;
      renderBody();
      await onChanged();
    } catch (error) {
      console.error('[admin:presentation-save]', error);
      showError(formatError(error, 'presentation-save'));
    } finally {
      busy = false;
    }
  }

  async function promotionNamesForVariant(variant: Variant): Promise<string[]> {
    const { data, error } = await supabase
      .from('promotion_items')
      .select('promotion_id')
      .eq('variant_id', variant.id)
      .eq('business_id', businessId);
    if (error) throw error;

    const promotionIds = (data ?? []).map((item) => item.promotion_id as number);
    if (promotionIds.length === 0) return [];

    const { data: promotions, error: promotionsError } = await supabase
      .from('promotions')
      .select('name')
      .eq('business_id', businessId)
      .in('id', promotionIds)
      .order('name');
    if (promotionsError) throw promotionsError;
    return (promotions ?? []).map((promotion) => promotion.name as string);
  }

  async function togglePresentation(variant: Variant): Promise<void> {
    if (busy) return;
    busy = true;
    clearError();

    try {
      if (variant.is_active) {
        const promotionNames = await promotionNamesForVariant(variant);
        if (promotionNames.length > 0) {
          const promotions =
            promotionNames.length === 1
              ? `la promoción "${promotionNames[0]}"`
              : `las promociones ${promotionNames.map((name) => `"${name}"`).join(', ')}`;
          showError(
            `No se puede desactivar la presentación "${variant.name}": está incluida en ${promotions}. Quitala de ${promotionNames.length === 1 ? 'la promoción' : 'las promociones'} antes de continuar.`,
          );
          return;
        }

        const activeCount = variants.filter((entry) => entry.is_active).length;
        const message =
          activeCount === 1
            ? `¿Desactivar la presentación "${variant.name}"? Es la última activa: el producto dejará de verse en el sitio.`
            : `¿Desactivar la presentación "${variant.name}"? Dejará de venderse hasta que la reactives.`;
        if (!window.confirm(message)) return;
      }

      const { error } = await supabase
        .from('variants')
        .update({ is_active: !variant.is_active, is_available: !variant.is_active })
        .eq('id', variant.id)
        .eq('business_id', businessId);
      if (error) throw error;

      if (!(await reload())) {
        await onChanged();
        return;
      }
      focusTable = true;
      renderBody();
      await onChanged();
    } catch (error) {
      console.error('[admin:presentation-save]', error);
      showError(formatError(error, 'presentation-save'));
    } finally {
      busy = false;
    }
  }

  async function removePresentation(variant: Variant): Promise<void> {
    if (busy) return;
    clearError();

    if (
      !confirmDelete(
        `¿Borrar la presentación "${variant.name}"? Si es la última activa, el producto dejará de verse en el sitio.`,
      )
    ) {
      return;
    }

    busy = true;
    try {
      const { error } = await supabase
        .from('variants')
        .delete()
        .eq('id', variant.id)
        .eq('business_id', businessId);
      if (error) throw error;

      if (!(await reload())) {
        await onChanged();
        return;
      }
      focusTable = true;
      renderBody();
      await onChanged();
    } catch (error) {
      console.error('[admin:presentation-delete]', error);
      showError(formatError(error, 'presentation-delete'));
    } finally {
      busy = false;
    }
  }

  const loaded = await reload();
  if (loaded) renderBody();
}

import { formatPrice } from '@carta/core';
import { formatError } from './errors';
import { checkboxField, labeledField, numberInput, textInput } from './form';
import { stateBadge } from './table-cells';
import { MAX_PRICE } from './limits';
import { supabase } from './supabase';
import { tableActions } from './table-cells';
import type { TableActionItem } from './table-cells';
import { h, clear, confirmDelete, columnHint, createTable, message, showMessage } from './ui';
import type { TableCell } from './ui';
import { listPresentations } from './presentations';
import type { Product, Presentation } from './types';
import { alert, check, createIcon, plus, trash, x } from '@carta/ui/icons';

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

  let presentations: Presentation[] = [];
  let editingId: number | null = null;
  let focusEdit = false;
  let focusTable = false;
  let loadFailed = false;
  let busy = false;

  const header = h(
    'div',
    { class: 'section__header' },
    h(
      'div',
      { class: 'section__title-group' },
      h('h3', { class: 'section__title' }, 'Presentaciones'),
      columnHint({
        label: 'Qué significa el estado de las presentaciones',
        lines: [
          'Oculto: no se ve en el sitio.',
          'No disponible: se ve con aviso, sin venta.',
          'Sin presentaciones activas el producto queda Borrador.',
        ],
      }),
    ),
  );
  const hint = h(
    'p',
    { class: 'hint' },
    'Cada presentación es una forma vendible con su propio precio: Chica, 500 g, Docena…',
  );

  const newName = textInput('new-name', null);
  newName.dataset.field = 'new-name';
  newName.setAttribute('aria-label', 'Nombre de la nueva presentación');
  newName.required = true;

  const newPrice = numberInput('new-price', null, 0, '1', MAX_PRICE);
  newPrice.dataset.field = 'new-price';
  newPrice.setAttribute('aria-label', 'Precio de la nueva presentación');
  newPrice.required = true;

  const newAvailableField = checkboxField('new-available', 'Disponible', true);
  const newAvailable = newAvailableField.querySelector('input');
  if (newAvailable) {
    newAvailable.dataset.field = 'new-available';
    newAvailable.setAttribute('aria-label', 'Nueva presentación disponible');
  }

  const newNameField = labeledField('Nombre', newName);
  const newPriceField = labeledField('Precio', newPrice);

  const chips = h('div', { class: 'preset-chips' });
  for (const preset of PRESETS) {
    const chip = h('button', { class: 'btn btn--ghost preset-chip', type: 'button' }, preset);
    chip.addEventListener('click', () => {
      newName.value = preset;
      newName.focus();
    });
    chips.append(chip);
  }

  const addButton = h(
    'button',
    { class: 'btn btn--primary', type: 'button' },
    createIcon(plus),
    h('span', {}, 'Nueva presentación'),
  );
  addButton.addEventListener('click', () => void addPresentation());

  const addRow = h(
    'div',
    { class: 'presentation-add' },
    newNameField,
    newPriceField,
    newAvailableField,
    addButton,
  );

  const errorBox = message('error');
  errorBox.hidden = true;

  const body = h('div', {});

  root.append(header, hint, chips, addRow, errorBox, body);

  function showError(message: string): void {
    showMessage(errorBox, message);
  }

  function clearError(): void {
    errorBox.hidden = true;
  }

  async function reload(): Promise<boolean> {
    try {
      const all = await listPresentations(businessId);
      presentations = all.filter((presentation) => presentation.product_id === product.id);
      loadFailed = false;
      return true;
    } catch (error) {
      console.error('[admin:presentations-list]', error);
      loadFailed = true;
      showError(formatError(error));
      return false;
    }
  }

  function readRow(presentation: Presentation): TableCell[] {
    // .table__primary: el th de fila hereda muted/sm de .table th; el nombre
    // marca la jerarquía como en las demás tablas.
    const label = h('span', { class: 'table__primary' }, presentation.name);

    const items: TableActionItem[] = [
      {
        // "Marcar disponible" en una oculta no tiene efecto visible: disabled
        // con el porqué. "Marcar no disponible" siempre tiene efecto.
        label: presentation.is_available ? 'Marcar no disponible' : 'Marcar disponible',
        ariaLabel: presentation.is_available
          ? `Marcar no disponible la presentación ${presentation.name}`
          : `Marcar disponible la presentación ${presentation.name}`,
        icon: presentation.is_available ? alert : check,
        disabled: !presentation.is_available && !presentation.is_active,
        title:
          !presentation.is_available && !presentation.is_active
            ? 'Mostrá la presentación para poder marcarla disponible.'
            : undefined,
        onSelect: () => void setPresentationAvailability(presentation, !presentation.is_available),
      },
      {
        label: presentation.is_active ? 'Ocultar' : 'Mostrar',
        ariaLabel: `${presentation.is_active ? 'Ocultar' : 'Mostrar'} presentación ${presentation.name}`,
        icon: presentation.is_active ? x : check,
        onSelect: () => void togglePresentation(presentation),
      },
      {
        label: 'Borrar',
        ariaLabel: `Borrar presentación ${presentation.name}`,
        icon: trash,
        danger: true,
        onSelect: () => void removePresentation(presentation),
      },
    ];

    const actions = tableActions({
      entityName: `presentación ${presentation.name}`,
      onEdit: () => {
        clearError();
        editingId = presentation.id;
        focusEdit = true;
        renderBody();
      },
      items,
    });

    return [
      { content: label },
      { content: formatPrice(presentation.price) },
      { content: presentationStateBadge(presentation) },
      { content: actions },
    ];
  }

  function editRow(presentation: Presentation): TableCell[] {
    const name = textInput('edit-name', presentation.name);
    name.dataset.field = 'edit-name';
    name.setAttribute('aria-label', 'Nombre de la presentación');
    name.required = true;

    const price = numberInput('edit-price', presentation.price, 0, '1', MAX_PRICE);
    price.dataset.field = 'edit-price';
    price.setAttribute('aria-label', 'Precio de la presentación');
    price.required = true;

    const nameField = labeledField('Nombre', name);
    const priceField = labeledField('Precio', price);

    const availableField = checkboxField('edit-available', 'Disponible', presentation.is_available);
    const available = availableField.querySelector('input');
    if (available) {
      available.dataset.field = 'edit-available';
      available.setAttribute('aria-label', 'Presentación disponible');
      available.disabled = !presentation.is_active;
    }

    const save = h(
      'button',
      { class: 'btn btn--primary', type: 'button' },
      createIcon(check),
      h('span', {}, 'Guardar'),
    );
    save.addEventListener('click', () => void saveEdit(presentation, name, price, available));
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
      nameField,
      priceField,
      availableField,
      h('div', { class: 'table__actions' }, save, cancel),
    );

    return [{ content: editWrap, colspan: 4 }];
  }

  function presentationStateBadge(presentation: Presentation): HTMLElement {
    if (!presentation.is_active) return stateBadge('hidden', 'Oculta');
    if (!presentation.is_available) return stateBadge('unavailable', 'No disponible');
    return stateBadge('published', 'Disponible');
  }

  function renderBody(): void {
    if (loadFailed && presentations.length === 0) return;
    clear(body);

    if (presentations.length === 0) {
      body.append(
        h('p', { class: 'empty' }, 'No hay presentaciones todavía. Agregá al menos una para poder publicar.'),
      );
      return;
    }

    const rows = presentations.map((presentation) =>
      editingId === presentation.id ? editRow(presentation) : readRow(presentation),
    );
    body.append(
      h(
        'div',
        {
          class: 'table-wrap',
        },
        createTable({
          caption: 'Presentaciones',
          // rowHeader + clases de celda: en cards el nombre es el encabezado
          // de la card (th sin label) y el orden name → resumen → acciones
          // matchea las reglas de .table del container query.
          columns: [
            { label: 'Nombre', className: 'table__cell--name' },
            { label: 'Precio', className: 'table__cell--summary', align: 'center' },
            { label: 'Estado', className: 'table__cell--status' },
            { label: 'Acciones', className: 'table__cell--actions' },
          ],
          rows,
          rowHeader: true,
          tableClass: 'table--presentations',
        }),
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
    if (
      priceText === '' ||
      !Number.isFinite(value) ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > MAX_PRICE
    ) {
      return null;
    }
    return value;
  }

  function invalidPriceMessage(): string {
    return 'El precio debe ser un número entero (sin centavos), entre 0 y 99.999.999.';
  }

  async function addPresentation(): Promise<void> {
    if (busy) return;
    clearError();

    const name = newName.value.trim();
    if (!name) {
      showError('El nombre de la presentación es obligatorio.');
      newName.focus();
      return;
    }

    const price = validPrice(newPrice.value.trim());
    if (price == null) {
      showError(invalidPriceMessage());
      newPrice.focus();
      return;
    }

    busy = true;
    try {
      const { error } = await supabase.from('presentations').insert({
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
    presentation: Presentation,
    nameInput: HTMLInputElement,
    priceInput: HTMLInputElement,
    availableInput: HTMLInputElement | null,
  ): Promise<void> {
    if (busy) return;
    clearError();

    const name = nameInput.value.trim();
    if (!name) {
      showError('El nombre de la presentación es obligatorio.');
      nameInput.focus();
      return;
    }

    const price = validPrice(priceInput.value.trim());
    if (price == null) {
      showError(invalidPriceMessage());
      priceInput.focus();
      return;
    }

    busy = true;
    try {
      const { error } = await supabase
        .from('presentations')
        .update({
          name,
          price,
          is_available: presentation.is_active ? (availableInput?.checked ?? false) : false,
        })
        .eq('id', presentation.id)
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

  async function promotionNamesForPresentation(presentation: Presentation): Promise<string[]> {
    const { data, error } = await supabase
      .from('promotion_items')
      .select('promotion_id')
      .eq('presentation_id', presentation.id)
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

  async function togglePresentation(presentation: Presentation): Promise<void> {
    if (busy) return;
    busy = true;
    clearError();

    try {
      if (presentation.is_active) {
        const promotionNames = await promotionNamesForPresentation(presentation);
        if (promotionNames.length > 0) {
          const promotions =
            promotionNames.length === 1
              ? `la promoción "${promotionNames[0]}"`
              : `las promociones ${promotionNames.map((name) => `"${name}"`).join(', ')}`;
          showError(
            `No se puede ocultar la presentación "${presentation.name}": está incluida en ${promotions}. Quitala de ${promotionNames.length === 1 ? 'la promoción' : 'las promociones'} antes de continuar.`,
          );
          return;
        }

        const activeCount = presentations.filter((entry) => entry.is_active).length;
        const message =
          activeCount === 1
            ? `¿Ocultar la presentación "${presentation.name}"? Es la última activa: el producto dejará de verse en el sitio.`
            : `¿Ocultar la presentación "${presentation.name}"? Dejará de venderse hasta que la vuelvas a mostrar.`;
        if (!window.confirm(message)) return;
      }

      const { error } = await supabase
        .from('presentations')
        .update({ is_active: !presentation.is_active, is_available: !presentation.is_active })
        .eq('id', presentation.id)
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

  async function setPresentationAvailability(
    presentation: Presentation,
    available: boolean,
  ): Promise<void> {
    if (busy) return;
    busy = true;
    clearError();

    try {
      const { error } = await supabase
        .from('presentations')
        .update({ is_available: available })
        .eq('id', presentation.id)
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

  async function removePresentation(presentation: Presentation): Promise<void> {
    if (busy) return;
    clearError();

    if (
      !confirmDelete(
        `¿Borrar la presentación "${presentation.name}"? Si es la última activa, el producto dejará de verse en el sitio.`,
      )
    ) {
      return;
    }

    busy = true;
    try {
      const { error } = await supabase
        .from('presentations')
        .delete()
        .eq('id', presentation.id)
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

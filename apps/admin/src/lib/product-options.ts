import { formatPrice } from '@carta/core';
import { supabase } from './supabase';
import { formatError } from './errors';
import { h, clear, confirmDelete, createTable, message, showMessage, showFormDialog } from './ui';
import { tableActions } from './table-cells';
import {
  labeledField,
  textInput,
  numberInput,
  checkboxField,
  formActions,
  formErrorMessage,
  showFormError,
  clearFormError,
  readString,
  readNumber,
  readBoolean,
} from './form';
import { MAX_SELECT, MIN_PRICE_DELTA, MAX_PRICE_DELTA } from './limits';
import type { Option, OptionGroup, Product } from './types';
import { createIcon, pencil, plus, trash } from '@carta/ui/icons';
import type { IconSource } from '@carta/ui/icons';

const PRODUCT_SELECT =
  'id, business_id, category_id, name, description, image_path, dietary_tags, allergens, sort_order, is_active, is_available, is_recommended';

export interface ProductOptionsDeps {
  isProductActive(): boolean;
  onProductDeactivated(product: Product): void;
  onShortfallsChanged(shortfalls: string[]): void;
}

export function optionShortfalls(
  groups: OptionGroup[],
  optionsByGroup: Map<number, Option[]>,
): string[] {
  const motivos: string[] = [];
  for (const group of groups) {
    const count = optionsByGroup.get(group.id)?.length ?? 0;
    if (group.min_select > count) {
      motivos.push(
        `Grupo "${group.name}": opciones insuficientes para el mínimo (requiere ${group.min_select}, hay ${count})`,
      );
    }
  }
  return motivos;
}

function deltaLabel(value: number): string {
  if (value > 0) return `+${formatPrice(value)}`;
  if (value < 0) return `−${formatPrice(Math.abs(value))}`;
  return '—';
}

function ruleLabel(group: OptionGroup): string {
  const min = group.min_select;
  const max = group.max_select;
  if (min >= 1 && max === 1) return 'Obligatorio · elegí 1';
  if (min >= 1 && max == null) return `Obligatorio · al menos ${min}`;
  if (min >= 1) return `Obligatorio · entre ${min} y ${max}`;
  if (max === 1) return 'Opcional · elegí 1';
  if (max != null) return `Opcional · hasta ${max}`;
  return 'Opcional · sin límite';
}

function linkButton(
  label: string,
  onClick: () => void,
  extra = '',
  ariaLabel?: string,
  icon?: IconSource,
): HTMLButtonElement {
  const button = h(
    'button',
    { class: `btn btn--link ${extra}`, type: 'button', 'aria-label': ariaLabel },
    ...(icon ? [createIcon(icon)] : []),
    h('span', {}, label),
  );
  button.addEventListener('click', onClick);
  return button;
}

export async function mountProductOptions(
  root: HTMLElement,
  productId: number,
  businessId: number,
  deps?: ProductOptionsDeps,
): Promise<void> {
  clear(root);

  const header = h('div', { class: 'module__header' });
  const titleGroup = h(
    'div',
    { class: 'section__title-group' },
    h('h3', { class: 'module__subtitle' }, 'Opciones · personalización'),
    h(
      'p',
      { class: 'hint' },
      'Creá grupos de personalización, definí cuántas opciones se eligen y agregá cada opción.',
    ),
  );
  header.append(titleGroup);
  const addGroup = h(
    'button',
    { class: 'btn btn--primary', type: 'button' },
    createIcon(plus),
    h('span', {}, 'Nuevo grupo'),
  );
  addGroup.addEventListener('click', () => void openGroupForm(null));
  header.append(addGroup);

  const errorBox = message('error');
  errorBox.hidden = true;
  const body = h('div', { class: 'option-groups' });
  root.append(header, errorBox, body);

  let groups: OptionGroup[] = [];
  let optionsByGroup = new Map<number, Option[]>();

  async function load(): Promise<void> {
    const { data: groupRows, error } = await supabase
      .from('option_groups')
      .select('id, business_id, product_id, name, min_select, max_select, sort_order, is_active')
      .eq('product_id', productId)
      .order('sort_order')
      .order('name');
    if (error) throw error;
    groups = (groupRows ?? []) as OptionGroup[];

    optionsByGroup = new Map();
    if (groups.length > 0) {
      const { data: optionRows, error: optionError } = await supabase
        .from('options')
        .select('id, business_id, option_group_id, name, price_delta, is_default, sort_order, is_active')
        .in(
          'option_group_id',
          groups.map((group) => group.id),
        )
        .order('sort_order')
        .order('name');
      if (optionError) throw optionError;
      for (const option of (optionRows ?? []) as Option[]) {
        const list = optionsByGroup.get(option.option_group_id) ?? [];
        list.push(option);
        optionsByGroup.set(option.option_group_id, list);
      }
    }
    deps?.onShortfallsChanged(optionShortfalls(groups, optionsByGroup));
  }

  function render(): void {
    clear(body);
    if (groups.length === 0) {
      body.append(
        h(
          'p',
          { class: 'empty' },
          'No hay grupos todavía. Creá uno (ej. "Extras" o "Punto de cocción").',
        ),
      );
      return;
    }
    for (const group of groups) body.append(renderGroup(group));
  }

  function renderGroup(group: OptionGroup): HTMLElement {
    const card = h('div', { class: 'card' });

    const head = h('div', { class: 'module__header' });
    const info = h('div', {});
    info.append(h('strong', {}, `Grupo: ${group.name}`));
    info.append(h('div', { class: 'hint' }, `Regla de selección: ${ruleLabel(group)}`));
    head.append(info);

    const actions = h('div', { class: 'table__actions' });
    actions.append(
      linkButton(
        'Nueva opción',
        () => void openOptionForm(group, null),
        '',
        `Nueva opción en el grupo ${group.name}`,
        plus,
      ),
      linkButton(
        'Editar grupo',
        () => void openGroupForm(group),
        '',
        `Editar grupo ${group.name}`,
        pencil,
      ),
      linkButton(
        'Borrar grupo',
        () => void removeGroup(group),
        'btn--danger',
        `Borrar grupo ${group.name}`,
        trash,
      ),
    );
    head.append(actions);
    card.append(head);

    const options = optionsByGroup.get(group.id) ?? [];
    if (options.length === 0) {
      card.append(h('p', { class: 'empty' }, 'No hay opciones todavía.'));
    } else {
    const rows = options.map((option) => {
      // .table__primary: el th de fila hereda muted/sm de .table th; el nombre
      // marca la jerarquía como en las demás tablas.
      const label = h('span', { class: 'table__primary' }, option.name);
      const actions = tableActions({
        entityName: `opción ${option.name}`,
        onEdit: () => void openOptionForm(group, option),
        items: [
          {
            label: 'Borrar',
            ariaLabel: `Borrar opción ${option.name}`,
            icon: trash,
            danger: true,
            onSelect: () => void removeOption(option),
          },
        ],
      });
      return [
        { content: label },
        { content: deltaLabel(Number(option.price_delta)) },
        { content: option.is_default ? 'Sí' : 'No' },
        { content: actions },
      ];
    });
    card.append(
      h(
        'div',
        {
          class: 'table-wrap',
        },
        createTable({
          caption: 'Opciones',
          // rowHeader + clases de celda: en cards el nombre encabeza la card y
          // el orden name → summary → acciones matchea las reglas del container.
          columns: [
            { label: 'Opción', className: 'table__cell--name' },
            { label: 'Precio', className: 'table__cell--summary', align: 'center' },
            { label: 'Por defecto', className: 'table__cell--summary', align: 'center' },
            { label: 'Acciones', className: 'table__cell--actions' },
          ],
          rows,
          rowHeader: true,
          tableClass: 'table--options',
        }),
      ),
    );
    }

    return card;
  }

  async function refresh(): Promise<void> {
    try {
      await load();
      errorBox.hidden = true;
      render();
    } catch (error) {
      console.error('[admin:options-list]', error);
      showMessage(errorBox, formatError(error));
    }
  }

  async function openGroupForm(group: OptionGroup | null): Promise<void> {
    const form = h('form', {});
    const name = textInput('name', group?.name ?? null);
    name.required = true;
    const max = numberInput('max_select', group?.max_select ?? null, 0, '1', MAX_SELECT);
    max.placeholder = 'Sin límite';
    form.append(
      formErrorMessage(),
      h('p', { class: 'hint' }, 'Los campos con * son obligatorios.'),
      labeledField('Nombre', name),
      labeledField('Mínimo a elegir (0 = opcional)', numberInput('min_select', group?.min_select ?? 0, 0, '1', MAX_SELECT)),
      labeledField('Máximo a elegir (vacío = sin límite)', max),
      h('p', { class: 'hint' }, 'El mínimo puede superar la cantidad de opciones cargadas; se valida al mostrarlo.'),
      formActions(),
    );
    const dialog = showFormDialog(group ? 'Editar grupo' : 'Nuevo grupo', form);
    form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    let submitting = false;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormError(form);
      const nameValue = readString(form, 'name');
      if (!nameValue) {
        showFormError(form, 'El nombre es obligatorio.');
        return;
      }
      const minValue = Math.max(0, Math.trunc(readNumber(form, 'min_select')) || 0);
      const maxControl = form.elements.namedItem('max_select');
      const maxText = maxControl instanceof HTMLInputElement ? maxControl.value.trim() : '';
      const maxValue = maxText === '' ? null : Math.max(0, Math.trunc(Number(maxText)) || 0);
      const minControl = form.elements.namedItem('min_select');
      if (minValue > MAX_SELECT) {
        showFormError(form, 'El mínimo a elegir debe estar entre 0 y 999.');
        if (minControl instanceof HTMLInputElement) minControl.focus();
        return;
      }
      if (maxValue != null && maxValue > MAX_SELECT) {
        showFormError(form, 'El máximo a elegir debe estar entre 0 y 999.');
        max.focus();
        return;
      }
      if (maxValue != null && maxValue < minValue) {
        showFormError(form, 'El máximo no puede ser menor que el mínimo.');
        return;
      }
      const currentCount = group ? (optionsByGroup.get(group.id)?.length ?? 0) : 0;
      const willViolateMin =
        deps?.isProductActive() === true && minValue > currentCount;
      if (willViolateMin) {
        const confirmed = confirmDelete(
          `El mínimo (${minValue}) supera las opciones cargadas del grupo "${nameValue}" (hay ${currentCount}): eso bloquea "Agregar al carrito" en el sitio, así que el producto se ocultará. ¿Guardar igual?`,
        );
        if (!confirmed) return;
      }
      if (submitting) return;
      submitting = true;
      if (submit) submit.disabled = true;
      const payload = {
        business_id: businessId,
        product_id: productId,
        name: nameValue,
        min_select: minValue,
        max_select: maxValue,
      };
      let productDeactivated = false;
      try {
        if (willViolateMin) {
          const { data, error } = await supabase
            .from('products')
            .update({ is_active: false, is_available: false })
            .eq('id', productId)
            .eq('business_id', businessId)
            .select(PRODUCT_SELECT)
            .single();
          if (error) throw error;
          deps?.onProductDeactivated(data as Product);
          productDeactivated = true;
        }
        if (group) {
          const { error } = await supabase
            .from('option_groups')
            .update(payload)
            .eq('id', group.id)
            .eq('business_id', businessId);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('option_groups').insert(payload);
          if (error) throw error;
        }
        dialog.close();
        await refresh();
      } catch (error) {
        console.error('[admin:option-group-save]', error);
        const context = productDeactivated
          ? 'El producto quedó oculto; el grupo no se guardó. '
          : '';
        showFormError(form, `${context}${formatError(error, 'option-group-save')}`);
        submitting = false;
        if (submit) submit.disabled = false;
      }
    });
  }

  async function removeGroup(group: OptionGroup): Promise<void> {
    if (!confirmDelete(`¿Borrar el grupo "${group.name}" y sus opciones?`)) return;
    let failure: string | null = null;
    try {
      const { error } = await supabase
        .from('option_groups')
        .delete()
        .eq('id', group.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      console.error('[admin:option-group-delete]', error);
      failure = formatError(error);
    }
    await refresh();
    if (failure) showMessage(errorBox, failure);
  }

  async function openOptionForm(group: OptionGroup, option: Option | null): Promise<void> {
    const form = h('form', {});
    const name = textInput('name', option?.name ?? null);
    name.required = true;
    form.append(
      formErrorMessage(),
      h('p', { class: 'hint' }, 'Los campos con * son obligatorios.'),
      labeledField('Nombre', name),
      labeledField('Precio (+ / −)', numberInput('price_delta', option?.price_delta ?? 0, MIN_PRICE_DELTA, '0.01', MAX_PRICE_DELTA)),
      checkboxField('is_default', 'Por defecto ("viene con")', option?.is_default ?? false),
      formActions(),
    );
    const dialog = showFormDialog(option ? 'Editar opción' : 'Nueva opción', form);
    form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    let submitting = false;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormError(form);
      const nameValue = readString(form, 'name');
      if (!nameValue) {
        showFormError(form, 'El nombre es obligatorio.');
        return;
      }
      const deltaControl = form.elements.namedItem('price_delta');
      const deltaText = deltaControl instanceof HTMLInputElement ? deltaControl.value : '';
      const delta = Number(deltaText) || 0;
      if (delta < MIN_PRICE_DELTA || delta > MAX_PRICE_DELTA) {
        showFormError(form, 'El precio debe estar entre -9.999,99 y 99.999,99.');
        if (deltaControl instanceof HTMLInputElement) deltaControl.focus();
        return;
      }
      if (submitting) return;
      submitting = true;
      if (submit) submit.disabled = true;
      const payload = {
        business_id: businessId,
        option_group_id: group.id,
        name: nameValue,
        price_delta: readNumber(form, 'price_delta') || 0,
        is_default: readBoolean(form, 'is_default'),
      };
      try {
        if (option) {
          const { error } = await supabase
            .from('options')
            .update(payload)
            .eq('id', option.id)
            .eq('business_id', businessId);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('options').insert(payload);
          if (error) throw error;
        }
        dialog.close();
        await refresh();
      } catch (error) {
        console.error('[admin:option-save]', error);
        showFormError(form, formatError(error, 'option-save'));
        submitting = false;
        if (submit) submit.disabled = false;
      }
    });
  }

  async function removeOption(option: Option): Promise<void> {
    const group = groups.find((g) => g.id === option.option_group_id);
    const remaining = (optionsByGroup.get(option.option_group_id)?.length ?? 0) - 1;
    const willViolateMin = deps?.isProductActive() === true && !!group && group.min_select > remaining;
    if (willViolateMin) {
      const confirmed = confirmDelete(
        `Borrar la opción "${option.name}" dejará el grupo "${group.name}" con menos opciones que su mínimo (${group.min_select}): esto ocultará el producto. ¿Borrar igual?`,
      );
      if (!confirmed) return;
      let failure: string | null = null;
      try {
        const { data, error } = await supabase
          .from('products')
          .update({ is_active: false, is_available: false })
          .eq('id', productId)
          .eq('business_id', businessId)
          .select(PRODUCT_SELECT)
          .single();
        if (error) throw error;
        deps?.onProductDeactivated(data as Product);
        const deleteResult = await supabase
          .from('options')
          .delete()
          .eq('id', option.id)
          .eq('business_id', businessId);
        if (deleteResult.error) throw deleteResult.error;
      } catch (error) {
        console.error('[admin:option-delete]', error);
        failure = formatError(error);
      }
      await refresh();
      if (failure) showMessage(errorBox, failure);
      return;
    }
    if (!confirmDelete(`¿Borrar la opción "${option.name}"?`)) return;
    let failure: string | null = null;
    try {
      const { error } = await supabase
        .from('options')
        .delete()
        .eq('id', option.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      console.error('[admin:option-delete]', error);
      failure = formatError(error);
    }
    await refresh();
    if (failure) showMessage(errorBox, failure);
  }

  await refresh();
}

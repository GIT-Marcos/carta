import { formatPrice } from '@pedidos/core';
import { supabase } from './supabase';
import { formatError } from './errors';
import { h, clear, confirmDelete, createTable, showFormDialog } from './ui';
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
import type { Option, OptionGroup } from './types';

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
): HTMLButtonElement {
  const button = h(
    'button',
    { class: `btn btn--link ${extra}`, type: 'button', 'aria-label': ariaLabel },
    label,
  );
  button.addEventListener('click', onClick);
  return button;
}

export async function mountProductOptions(
  root: HTMLElement,
  productId: number,
  businessId: number,
): Promise<void> {
  clear(root);

  const header = h('div', { class: 'section__header' });
  header.append(h('h3', { class: 'section__title' }, 'Opciones'));
  const addGroup = h('button', { class: 'btn btn--primary', type: 'button' }, 'Nuevo grupo');
  addGroup.addEventListener('click', () => void openGroupForm(null));
  header.append(addGroup);

  const errorBox = h('p', { class: 'form__error', role: 'alert' });
  errorBox.hidden = true;
  const body = h('div', {});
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
  }

  function render(): void {
    clear(body);
    if (groups.length === 0) {
      body.append(
        h(
          'p',
          { class: 'empty' },
          'Sin opciones. Agregá un grupo (ej. "Extras" o "Punto de cocción").',
        ),
      );
      return;
    }
    for (const group of groups) body.append(renderGroup(group));
  }

  function renderGroup(group: OptionGroup): HTMLElement {
    const card = h('div', { class: 'card' });

    const head = h('div', { class: 'section__header' });
    const info = h('div', {});
    info.append(h('strong', {}, group.name));
    info.append(h('div', { class: 'form__status' }, ruleLabel(group)));
    head.append(info);

    const actions = h('div', { class: 'table__actions' });
    actions.append(
      linkButton(
        'Agregar opción',
        () => void openOptionForm(group, null),
        '',
        `Agregar opción al grupo ${group.name}`,
      ),
      linkButton('Editar grupo', () => void openGroupForm(group), '', `Editar grupo ${group.name}`),
      linkButton(
        'Borrar grupo',
        () => void removeGroup(group),
        'btn--danger',
        `Borrar grupo ${group.name}`,
      ),
    );
    head.append(actions);
    card.append(head);

    const options = optionsByGroup.get(group.id) ?? [];
    if (options.length === 0) {
      card.append(h('p', { class: 'empty' }, 'Sin opciones.'));
    } else {
      const rows = options.map((option) => {
        const actionsCell = h('td', {});
        const optionActions = h('div', { class: 'table__actions' });
        optionActions.append(
          linkButton(
            'Editar',
            () => void openOptionForm(group, option),
            '',
            `Editar opción ${option.name}`,
          ),
          linkButton(
            'Borrar',
            () => void removeOption(option),
            'btn--danger',
            `Borrar opción ${option.name}`,
          ),
        );
        actionsCell.append(optionActions);
        return [
          h('td', {}, option.name),
          h('td', {}, deltaLabel(Number(option.price_delta))),
          h('td', {}, option.is_default ? 'Sí' : '—'),
          actionsCell,
        ];
      });
      card.append(
        h(
          'div',
          {
            class: 'table-wrap',
            role: 'region',
            'aria-label': `Opciones de ${group.name}`,
            tabindex: '0',
          },
          createTable(['Nombre', 'Precio', 'Por defecto', 'Acciones'], rows),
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
      errorBox.textContent = formatError(error);
      errorBox.hidden = false;
    }
  }

  async function openGroupForm(group: OptionGroup | null): Promise<void> {
    const form = h('form', { class: 'modal__form' });
    const name = textInput('name', group?.name ?? null);
    name.required = true;
    const max = numberInput('max_select', group?.max_select ?? null, 0, '1', MAX_SELECT);
    max.placeholder = 'Sin límite';
    form.append(
      formErrorMessage(),
      labeledField('Nombre', name),
      labeledField('Mínimo a elegir (0 = opcional)', numberInput('min_select', group?.min_select ?? 0, 0, '1', MAX_SELECT)),
      labeledField('Máximo a elegir (vacío = sin límite)', max),
      formActions(),
    );
    const dialog = showFormDialog(group ? 'Editar grupo' : 'Nuevo grupo', form);
    form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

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
      const payload = {
        business_id: businessId,
        product_id: productId,
        name: nameValue,
        min_select: minValue,
        max_select: maxValue,
      };
      try {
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
        showFormError(form, formatError(error, 'option-group-save'));
      }
    });
  }

  async function removeGroup(group: OptionGroup): Promise<void> {
    if (!confirmDelete(`¿Borrar el grupo "${group.name}" y sus opciones?`)) return;
    try {
      const { error } = await supabase
        .from('option_groups')
        .delete()
        .eq('id', group.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      console.error('[admin:option-group-delete]', error);
      window.alert(formatError(error));
    }
    await refresh();
  }

  async function openOptionForm(group: OptionGroup, option: Option | null): Promise<void> {
    const form = h('form', { class: 'modal__form' });
    const name = textInput('name', option?.name ?? null);
    name.required = true;
    form.append(
      formErrorMessage(),
      labeledField('Nombre', name),
      labeledField('Precio (+ / −)', numberInput('price_delta', option?.price_delta ?? 0, MIN_PRICE_DELTA, '0.01', MAX_PRICE_DELTA)),
      checkboxField('is_default', 'Por defecto ("viene con")', option?.is_default ?? false),
      formActions(),
    );
    const dialog = showFormDialog(option ? 'Editar opción' : 'Nueva opción', form);
    form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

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
      }
    });
  }

  async function removeOption(option: Option): Promise<void> {
    if (!confirmDelete(`¿Borrar la opción "${option.name}"?`)) return;
    try {
      const { error } = await supabase
        .from('options')
        .delete()
        .eq('id', option.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      console.error('[admin:option-delete]', error);
      window.alert(formatError(error));
    }
    await refresh();
  }

  await refresh();
}

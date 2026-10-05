import { supabase } from './supabase';
import { formatError } from './errors';
import { h, clear, confirmDelete, createTable, showFormDialog } from './ui';
import {
  labeledField,
  labeledBlock,
  textInput,
  numberInput,
  textareaInput,
  checkboxField,
  selectField,
  formActions,
  formErrorMessage,
  showFormError,
  clearFormError,
  readString,
  readOptionalString,
  readNumber,
  readBoolean,
  type SelectOption,
} from './form';
import { listVariants } from './variants';
import type { AppContext, Promotion } from './types';

const TABLE = 'promotions';
const DAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

interface PromotionPayload {
  business_id: number;
  name: string;
  description: string | null;
  days: number[];
  price: number;
  is_active: boolean;
  is_available: boolean;
}

interface ItemInput {
  variant_id: number;
  quantity: number;
}

async function listPromotions(businessId: number): Promise<Promotion[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('id, business_id, name, description, days, price, is_active, is_available')
    .eq('business_id', businessId)
    .order('name');
  if (error) throw error;
  return (data ?? []) as Promotion[];
}

function daysSummary(days: number[]): string {
  if (!days || days.length === 0) return 'Todos los días';
  return [...days].sort((a, b) => a - b).map((day) => DAY_LABELS[day] ?? String(day)).join(', ');
}

function daysEditor(selected: number[]): { element: HTMLElement; read: () => number[] } {
  const wrap = h('div', { class: 'days' });
  for (let day = 0; day <= 6; day++) {
    wrap.append(checkboxField(`day-${day}`, DAY_LABELS[day], selected.includes(day)));
  }
  function read(): number[] {
    const days: number[] = [];
    for (let day = 0; day <= 6; day++) {
      const el = wrap.querySelector(`input[name="day-${day}"]`);
      if (el instanceof HTMLInputElement && el.checked) days.push(day);
    }
    return days;
  }
  return { element: wrap, read };
}

function itemsEditor(
  variantOptions: SelectOption[],
  initial: ItemInput[],
): { element: HTMLElement; read: () => ItemInput[] } {
  const list = h('div', { class: 'promo-items' });

  function addRow(variantId?: number, quantity?: number): void {
    const row = h('div', { class: 'promo-item' });
    const select = selectField(
      'item-variant',
      variantOptions,
      variantId != null ? String(variantId) : (variantOptions[0]?.value ?? ''),
    );
    const qty = numberInput('item-quantity', quantity ?? 1, 1, '1');
    qty.required = true;
    const removeButton = h('button', { class: 'btn btn--link btn--danger', type: 'button' }, 'Quitar');
    removeButton.addEventListener('click', () => row.remove());
    row.append(select, qty, removeButton);
    list.append(row);
  }

  for (const item of initial) addRow(item.variant_id, item.quantity);

  const addButton = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Agregar variante');
  addButton.addEventListener('click', () => addRow());

  const element = h('div', {});
  element.append(list, addButton);

  function read(): ItemInput[] {
    const items: ItemInput[] = [];
    for (const row of list.querySelectorAll('.promo-item')) {
      const select = row.querySelector('select');
      const input = row.querySelector('input[type="number"]');
      if (select instanceof HTMLSelectElement && input instanceof HTMLInputElement) {
        const variantId = Number(select.value);
        const quantity = Number(input.value);
        if (!Number.isNaN(variantId) && quantity > 0) {
          items.push({ variant_id: variantId, quantity });
        }
      }
    }
    return items;
  }

  return { element, read };
}

export async function mountPromotions(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;

  function linkButton(label: string, onClick: () => void, extra = ''): HTMLButtonElement {
    const button = h('button', { class: `btn btn--link ${extra}`, type: 'button' }, label);
    button.addEventListener('click', onClick);
    return button;
  }

  function renderHeader(onAdd: () => void): HTMLElement {
    const header = h('div', { class: 'section__header' });
    const addButton = h('button', { class: 'btn btn--primary', type: 'button' }, 'Nueva promoción');
    addButton.addEventListener('click', onAdd);
    header.append(h('h2', { class: 'section__title' }, 'Promociones'), addButton);
    return header;
  }

  function rowActions(promotion: Promotion): HTMLElement {
    const wrap = h('div', { class: 'table__actions' });
    wrap.append(
      linkButton('Editar', () => void openForm(promotion)),
      linkButton(promotion.is_active ? 'Desactivar' : 'Activar', () => void toggle(promotion, 'is_active')),
      linkButton(
        promotion.is_available ? 'No disponible' : 'Disponible',
        () => void toggle(promotion, 'is_available'),
      ),
      linkButton('Borrar', () => void remove(promotion), 'btn--danger'),
    );
    return wrap;
  }

  async function reload(): Promise<void> {
    clear(root);
    const errorBox = h('p', { class: 'form__error', role: 'alert' });
    errorBox.hidden = true;

    let promotions: Promotion[];
    try {
      promotions = await listPromotions(businessId);
    } catch (error) {
      root.append(renderHeader(() => void openForm(null)), errorBox);
      errorBox.textContent = formatError(error);
      errorBox.hidden = false;
      return;
    }

    const body =
      promotions.length === 0
        ? h('p', { class: 'empty' }, 'No hay promociones todavía.')
        : createTable(
            ['Nombre', 'Precio', 'Días', 'Activa', 'Disponible', 'Acciones'],
            promotions.map((promotion) => [
              h('td', {}, promotion.name),
              h('td', {}, String(promotion.price)),
              h('td', {}, daysSummary(promotion.days)),
              h('td', {}, promotion.is_active ? 'Sí' : 'No'),
              h('td', {}, promotion.is_available ? 'Sí' : 'No'),
              h('td', {}, rowActions(promotion)),
            ]),
          );

    root.append(renderHeader(() => void openForm(null)), errorBox, body);
  }

  async function openForm(promotion: Promotion | null): Promise<void> {
    let variantOptions: SelectOption[] = [];
    try {
      const variants = await listVariants(businessId);
      variantOptions = variants.map((variant) => ({ value: String(variant.id), label: variant.name }));
    } catch {
      variantOptions = [];
    }

    let initialItems: ItemInput[] = [];
    if (promotion) {
      try {
        const { data, error } = await supabase
          .from('promotion_items')
          .select('variant_id, quantity')
          .eq('promotion_id', promotion.id)
          .eq('business_id', businessId);
        if (error) throw error;
        initialItems = (data ?? []) as ItemInput[];
      } catch {
        initialItems = [];
      }
    }

    const form = h('form', { class: 'modal__form' });
    const name = textInput('name', promotion?.name ?? null);
    name.required = true;
    const price = numberInput('price', promotion?.price ?? null, 0);
    price.required = true;

    form.append(formErrorMessage());
    if (variantOptions.length === 0) {
      form.append(h('p', { class: 'form__error' }, 'Primero creá variantes para poder armar una promoción.'));
    }

    const days = daysEditor(promotion?.days ?? []);
    const items = itemsEditor(variantOptions, initialItems);

    form.append(
      labeledField('Nombre', name),
      labeledField('Descripción', textareaInput('description', promotion?.description ?? null)),
      labeledField('Precio', price),
      labeledBlock('Días (sin marcar = todos)', days.element),
      labeledBlock('Variantes incluidas', items.element),
      checkboxField('is_active', 'Activa', promotion?.is_active ?? true),
      checkboxField('is_available', 'Disponible', promotion?.is_available ?? true),
      formActions(),
    );

    const dialog = showFormDialog(promotion ? 'Editar promoción' : 'Nueva promoción', form);
    form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormError(form);
      const payload: PromotionPayload = {
        business_id: businessId,
        name: readString(form, 'name'),
        description: readOptionalString(form, 'description'),
        days: days.read(),
        price: readNumber(form, 'price'),
        is_active: readBoolean(form, 'is_active'),
        is_available: readBoolean(form, 'is_available'),
      };
      const itemsPayload = items.read();

      try {
        let promotionId: number;
        if (promotion) {
          const { error } = await supabase
            .from(TABLE)
            .update(payload)
            .eq('id', promotion.id)
            .eq('business_id', businessId);
          if (error) throw error;
          promotionId = promotion.id;
        } else {
          const { data, error } = await supabase.from(TABLE).insert(payload).select('id').single();
          if (error) throw error;
          promotionId = (data as { id: number }).id;
        }

        const { error: deleteError } = await supabase
          .from('promotion_items')
          .delete()
          .eq('promotion_id', promotionId)
          .eq('business_id', businessId);
        if (deleteError) throw deleteError;

        if (itemsPayload.length > 0) {
          const { error: insertError } = await supabase.from('promotion_items').insert(
            itemsPayload.map((item) => ({
              promotion_id: promotionId,
              variant_id: item.variant_id,
              quantity: item.quantity,
              business_id: businessId,
            })),
          );
          if (insertError) throw insertError;
        }

        dialog.close();
        await reload();
      } catch (error) {
        showFormError(form, formatError(error));
      }
    });
  }

  async function toggle(promotion: Promotion, field: 'is_active' | 'is_available'): Promise<void> {
    try {
      const { error } = await supabase
        .from(TABLE)
        .update({ [field]: !promotion[field] })
        .eq('id', promotion.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    }
    await reload();
  }

  async function remove(promotion: Promotion): Promise<void> {
    if (!confirmDelete(`¿Borrar la promoción "${promotion.name}"? Se borrarán sus items.`)) {
      return;
    }
    try {
      const { error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', promotion.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    }
    await reload();
  }

  await reload();
}

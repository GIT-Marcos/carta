import { createCrudSection } from './crud';
import { supabase } from './supabase';
import { h } from './ui';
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
  readString,
  readOptionalString,
  readNumber,
  readBoolean,
  type SelectOption,
} from './form';
import { DAY_LABELS, daysSummary, formatPrice } from '@pedidos/core';
import { listVariants } from './variants';
import type { AppContext, Promotion } from './types';

const TABLE = 'promotions';

interface PromotionPayload {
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

function daysEditor(selected: number[]): HTMLElement {
  const wrap = h('div', { class: 'days' });
  for (let day = 0; day <= 6; day++) {
    wrap.append(checkboxField(`day-${day}`, DAY_LABELS[day], selected.includes(day)));
  }
  return wrap;
}

function readDays(form: HTMLFormElement): number[] {
  const days: number[] = [];
  for (let day = 0; day <= 6; day++) {
    const el = form.querySelector(`input[name="day-${day}"]`);
    if (el instanceof HTMLInputElement && el.checked) days.push(day);
  }
  return days;
}

function itemsEditor(variantOptions: SelectOption[], initial: ItemInput[]): HTMLElement {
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
  return element;
}

function readPromotionItems(form: HTMLFormElement): ItemInput[] {
  const items: ItemInput[] = [];
  for (const row of form.querySelectorAll('.promo-item')) {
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

async function loadVariantOptions(businessId: number): Promise<SelectOption[]> {
  try {
    const variants = await listVariants(businessId);
    return variants.map((variant) => ({ value: String(variant.id), label: variant.name }));
  } catch {
    return [];
  }
}

async function loadInitialItems(promotion: Promotion, businessId: number): Promise<ItemInput[]> {
  try {
    const { data, error } = await supabase
      .from('promotion_items')
      .select('variant_id, quantity')
      .eq('promotion_id', promotion.id)
      .eq('business_id', businessId);
    if (error) throw error;
    return (data ?? []) as ItemInput[];
  } catch {
    return [];
  }
}

function buildForm(
  promotion: Promotion | null,
  variantOptions: SelectOption[],
  initialItems: ItemInput[],
): HTMLFormElement {
  const form = h('form', { class: 'modal__form' });
  const name = textInput('name', promotion?.name ?? null);
  name.required = true;
  const price = numberInput('price', promotion?.price ?? null, 0);
  price.required = true;

  form.append(formErrorMessage());
  if (variantOptions.length === 0) {
    form.append(
      h('p', { class: 'form__error' }, 'Primero creá variantes para poder armar una promoción.'),
    );
  }

  form.append(
    labeledField('Nombre', name),
    labeledField('Descripción', textareaInput('description', promotion?.description ?? null)),
    labeledField('Precio', price),
    labeledBlock('Días (sin marcar = todos)', daysEditor(promotion?.days ?? [])),
    labeledBlock('Variantes incluidas', itemsEditor(variantOptions, initialItems)),
    checkboxField('is_active', 'Activa', promotion?.is_active ?? true),
    checkboxField('is_available', 'Disponible', promotion?.is_available ?? true),
    formActions(),
  );
  return form;
}

export async function mountPromotions(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;

  await createCrudSection<Promotion, PromotionPayload>({
    title: 'Promociones',
    addLabel: 'Nueva promoción',
    editLabel: 'Editar promoción',
    emptyLabel: 'No hay promociones todavía.',
    table: TABLE,
    columns: ['Nombre', 'Precio', 'Días', 'Activa', 'Disponible', 'Acciones'],
    list: (id) => listPromotions(id),
    cells: (promotion) => [
      h('td', {}, promotion.name),
      h('td', {}, formatPrice(promotion.price)),
      h('td', {}, daysSummary(promotion.days)),
      h('td', {}, promotion.is_active ? 'Sí' : 'No'),
      h('td', {}, promotion.is_available ? 'Sí' : 'No'),
    ],
    buildForm: async (promotion) => {
      const variantOptions = await loadVariantOptions(businessId);
      const initialItems = promotion ? await loadInitialItems(promotion, businessId) : [];
      return buildForm(promotion, variantOptions, initialItems);
    },
    readPayload: (form) => ({
      name: readString(form, 'name'),
      description: readOptionalString(form, 'description'),
      days: readDays(form),
      price: readNumber(form, 'price'),
      is_active: readBoolean(form, 'is_active'),
      is_available: readBoolean(form, 'is_available'),
    }),
    afterSave: async ({ form, savedId, businessId: bid }) => {
      if (savedId === null) return;

      const { error: deleteError } = await supabase
        .from('promotion_items')
        .delete()
        .eq('promotion_id', savedId)
        .eq('business_id', bid);
      if (deleteError) throw deleteError;

      const items = readPromotionItems(form);
      if (items.length === 0) return;

      const { error: insertError } = await supabase.from('promotion_items').insert(
        items.map((item) => ({
          promotion_id: savedId,
          variant_id: item.variant_id,
          quantity: item.quantity,
          business_id: bid,
        })),
      );
      if (insertError) throw insertError;
    },
    deleteMessage: (promotion) =>
      `¿Borrar la promoción "${promotion.name}"? Se borrarán sus items.`,
  })(root, ctx);
}

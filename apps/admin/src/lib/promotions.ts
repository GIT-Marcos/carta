import { createCrudSection } from './crud';
import { supabase } from './supabase';
import { h } from './ui';
import {
  showFormError,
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
import { DAY_LABELS, daysSummary, formatPrice, promotionReferencePrice } from '@pedidos/core';
import { listProducts } from './products';
import { listVariants } from './variants';
import type { AppContext, Product, Promotion, Variant } from './types';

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

interface VariantOptionSets {
  all: SelectOption[];
  active: SelectOption[];
  priceByVariant: Map<number, number>;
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

function itemsEditor(
  variantOptions: VariantOptionSets,
  initial: ItemInput[],
  priceByVariant: Map<number, number>,
): HTMLElement {
  const list = h('div', { class: 'promo-items' });
  const sum = h('p', { class: 'form__status' });

  function updateSum(): void {
    const total = promotionReferencePrice(readItemRows(list), (id) => priceByVariant.get(id));
    sum.textContent = `Suma de partes: ${formatPrice(total)}`;
  }

  function addRow(
    variantId?: number,
    quantity?: number,
    optionsForRow: SelectOption[] = variantOptions.active,
  ): void {
    const row = h('div', { class: 'promo-item' });
    const select = selectField(
      'item-variant',
      optionsForRow,
      variantId != null ? String(variantId) : (optionsForRow[0]?.value ?? ''),
    );
    const qty = numberInput('item-quantity', quantity ?? 1, 1, '1');
    qty.required = true;
    select.addEventListener('change', updateSum);
    qty.addEventListener('input', updateSum);
    const removeButton = h('button', { class: 'btn btn--link btn--danger', type: 'button' }, 'Quitar');
    removeButton.addEventListener('click', () => {
      row.remove();
      updateSum();
    });
    row.append(select, qty, removeButton);
    list.append(row);
    updateSum();
  }

  for (const item of initial) addRow(item.variant_id, item.quantity, variantOptions.all);
  updateSum();

  const addButton = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Agregar variante');
  addButton.disabled = variantOptions.active.length === 0;
  addButton.addEventListener('click', () => addRow());

  const element = h('div', {});
  element.append(list, sum, addButton);
  return element;
}

function readItemRows(container: ParentNode): ItemInput[] {
  const items: ItemInput[] = [];
  for (const row of container.querySelectorAll('.promo-item')) {
    const select = row.querySelector('select');
    const input = row.querySelector('input[type="number"]');
    if (!(select instanceof HTMLSelectElement) || !(input instanceof HTMLInputElement)) continue;
    const variantId = Number(select.value);
    const quantity = Number(input.value);
    if (Number.isInteger(variantId) && variantId > 0 && Number.isInteger(quantity) && quantity > 0) {
      items.push({ variant_id: variantId, quantity });
    }
  }
  return items;
}

function readPromotionItems(container: ParentNode): ItemInput[] {
  const totals = new Map<number, number>();
  for (const item of readItemRows(container)) {
    totals.set(item.variant_id, (totals.get(item.variant_id) ?? 0) + item.quantity);
  }
  return Array.from(totals, ([variant_id, quantity]) => ({ variant_id, quantity }));
}

function variantLabel(variant: Variant, product: Product | undefined): string {
  const productName = product?.name ?? 'Producto eliminado';
  const states: string[] = [];
  if (!variant.is_active) states.push('(inactiva)');
  else if (!variant.is_available) states.push('(no disponible)');
  if (product) {
    if (!product.is_active) states.push('(producto inactivo)');
    else if (!product.is_available) states.push('(producto no disponible)');
  }
  const suffix = states.length > 0 ? ` ${states.join(' ')}` : '';
  return `${productName} — ${variant.name} · ${formatPrice(variant.price)}${suffix}`;
}

async function loadVariantOptions(
  businessId: number,
  selectedIds: number[],
): Promise<VariantOptionSets> {
  const [variants, products] = await Promise.all([
    listVariants(businessId),
    listProducts(businessId),
  ]);
  const productById = new Map(products.map((product) => [product.id, product]));
  const priceByVariant = new Map<number, number>();
  for (const variant of variants) priceByVariant.set(variant.id, Number(variant.price));

  const grouped = new Map<number, Variant[]>();
  for (const variant of variants) {
    const list = grouped.get(variant.product_id) ?? [];
    list.push(variant);
    grouped.set(variant.product_id, list);
  }
  const ordered: Variant[] = [];
  for (const product of products) {
    const own = grouped.get(product.id);
    if (own) {
      ordered.push(...own);
      grouped.delete(product.id);
    }
  }
  for (const own of grouped.values()) ordered.push(...own);

  const toOption = (variant: Variant): SelectOption => {
    const product = productById.get(variant.product_id);
    return {
      value: String(variant.id),
      label: variantLabel(variant, product),
      group: product?.name ?? 'Otros',
    };
  };
  const selected = new Set(selectedIds);
  const all = ordered
    .filter((variant) => variant.is_active || selected.has(variant.id))
    .map(toOption);
  const active = ordered.filter((variant) => variant.is_active).map(toOption);
  return { all, active, priceByVariant };
}

async function loadInitialItems(promotion: Promotion, businessId: number): Promise<ItemInput[]> {
  const { data, error } = await supabase
    .from('promotion_items')
    .select('variant_id, quantity')
    .eq('promotion_id', promotion.id)
    .eq('business_id', businessId);
  if (error) throw error;
  return (data ?? []) as ItemInput[];
}

function buildForm(
  promotion: Promotion | null,
  variantOptions: VariantOptionSets,
  initialItems: ItemInput[],
): HTMLFormElement {
  const form = h('form', { class: 'modal__form' });
  const name = textInput('name', promotion?.name ?? null);
  name.required = true;
  const price = numberInput('price', promotion?.price ?? null, 0);
  price.required = true;

  form.append(formErrorMessage());
  if (variantOptions.all.length === 0) {
    form.append(
      h('p', { class: 'form__error' }, 'Primero creá variantes activas para poder armar una promoción.'),
    );
  }

  form.append(
    labeledField('Nombre', name),
    labeledField('Descripción', textareaInput('description', promotion?.description ?? null)),
    labeledField('Precio', price),
    labeledBlock('Días (sin marcar = todos)', daysEditor(promotion?.days ?? [])),
    labeledBlock(
      'Variantes incluidas',
      itemsEditor(variantOptions, initialItems, variantOptions.priceByVariant),
    ),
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
      const initialItems = promotion ? await loadInitialItems(promotion, businessId) : [];
      const variantOptions = await loadVariantOptions(
        businessId,
        initialItems.map((item) => item.variant_id),
      );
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
    errorContext: 'promotion-save',
    save: async ({ form, entity, businessId: bid, payload }) => {
      const items = readPromotionItems(form).map((item) => ({
        variant_id: item.variant_id,
        quantity: item.quantity,
      }));
      if (payload.is_active && items.length === 0) {
        showFormError(form, 'Una promoción activa debe incluir al menos una variante.');
        return false;
      }
      const { error } = await supabase.rpc('save_promotion', {
        p_promotion_id: entity?.id ?? null,
        p_business_id: bid,
        p_name: payload.name,
        p_description: payload.description,
        p_days: payload.days,
        p_price: payload.price,
        p_is_active: payload.is_active,
        p_is_available: payload.is_available,
        p_items: items,
      });
      if (error) throw error;
    },
    deleteMessage: (promotion) =>
      `¿Borrar la promoción "${promotion.name}"? Se borrarán sus items.`,
  })(root, ctx);
}

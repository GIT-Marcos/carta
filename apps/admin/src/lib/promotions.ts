import { createCrudSection } from './crud';
import { supabase } from './supabase';
import { statusContent } from './table-cells';
import { h, message } from './ui';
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
  readState,
  type SelectOption,
} from './form';
import {
  DAY_DISPLAY_ORDER,
  DAY_LABELS,
  daysSummary,
  evaluatePromotion,
  formatPrice,
  getPromotionStatus,
  promotionReferencePrice,
} from '@carta/core';
import type {
  CatalogIndex,
  CatalogProduct,
  CatalogPromotion,
  PromotionItem,
  PromotionStatus,
} from '@carta/core';
import { listCategories } from './categories';
import { listProducts } from './products';
import { listPresentations } from './presentations';
import { MAX_PRICE, MAX_QUANTITY } from './limits';
import type { AppContext, Product, Promotion, Presentation } from './types';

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
  presentation_id: number;
  quantity: number;
}

interface PresentationOptionSets {
  all: SelectOption[];
  active: SelectOption[];
  priceByPresentation: Map<number, number>;
}

interface PromotionRow extends Promotion {
  itemCount: number;
  referencePrice: number;
  status: PromotionStatus;
}

async function listPromotions(businessId: number): Promise<PromotionRow[]> {
  const [promotionsRes, itemsRes, categories, products, presentations] = await Promise.all([
    supabase
      .from(TABLE)
      .select('id, business_id, name, description, days, price, is_active, is_available')
      .eq('business_id', businessId)
      .order('name'),
    supabase
      .from('promotion_items')
      .select('promotion_id, presentation_id, quantity, business_id')
      .eq('business_id', businessId),
    listCategories(businessId),
    listProducts(businessId),
    listPresentations(businessId),
  ]);
  if (promotionsRes.error) throw promotionsRes.error;
  if (itemsRes.error) throw itemsRes.error;

  const promotions = (promotionsRes.data ?? []) as Promotion[];
  const items = (itemsRes.data ?? []) as PromotionItem[];
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const presentationsByProduct = new Map<number, Presentation[]>();
  for (const presentation of presentations) {
    const list = presentationsByProduct.get(presentation.product_id) ?? [];
    list.push(presentation);
    presentationsByProduct.set(presentation.product_id, list);
  }

  const index: CatalogIndex = {
    products: new Map(),
    presentations: new Map(),
    options: new Map(),
  };
  for (const product of products) {
    const ownPresentations = presentationsByProduct.get(product.id) ?? [];
    const catalogProduct: CatalogProduct = {
      product,
      category: product.category_id == null ? null : categoryById.get(product.category_id) ?? null,
      presentations: ownPresentations,
      optionGroups: [],
    };
    index.products.set(product.id, catalogProduct);
    for (const presentation of ownPresentations) {
      index.presentations.set(presentation.id, presentation);
    }
  }

  const itemsByPromotion = new Map<number, PromotionItem[]>();
  for (const item of items) {
    const list = itemsByPromotion.get(item.promotion_id) ?? [];
    list.push(item);
    itemsByPromotion.set(item.promotion_id, list);
  }

  return promotions.map((promotion) => {
    const entry: CatalogPromotion = {
      promotion,
      items: itemsByPromotion.get(promotion.id) ?? [],
    };
    return {
      ...promotion,
      itemCount: entry.items.length,
      referencePrice: evaluatePromotion(entry, index).referencePrice,
      status: getPromotionStatus(entry, index),
    };
  });
}

function daysEditor(selected: number[]): HTMLElement {
  const wrap = h('div', { class: 'days' });
  for (const day of DAY_DISPLAY_ORDER) {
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
  presentationOptions: PresentationOptionSets,
  initial: ItemInput[],
  priceByPresentation: Map<number, number>,
): HTMLElement {
  const list = h('div', { class: 'promo-items' });
  const sum = h('p', { class: 'form__status' });

  function updateSum(): void {
    const total = promotionReferencePrice(readItemRows(list), (id) => priceByPresentation.get(id));
    sum.textContent = `Suma de partes: ${formatPrice(total)}`;
  }

  function addRow(
    presentationId?: number,
    quantity?: number,
    optionsForRow: SelectOption[] = presentationOptions.active,
  ): void {
    const row = h('div', { class: 'promo-item' });
    const select = selectField(
      'item-presentation',
      optionsForRow,
      presentationId != null ? String(presentationId) : (optionsForRow[0]?.value ?? ''),
    );
    const qty = numberInput('item-quantity', quantity ?? 1, 1, '1', MAX_QUANTITY);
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

  for (const item of initial) addRow(item.presentation_id, item.quantity, presentationOptions.all);
  updateSum();

  const addButton = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Agregar presentación');
  addButton.disabled = presentationOptions.active.length === 0;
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
    const presentationId = Number(select.value);
    const quantity = Number(input.value);
    if (
      Number.isInteger(presentationId) &&
      presentationId > 0 &&
      Number.isInteger(quantity) &&
      quantity > 0
    ) {
      items.push({ presentation_id: presentationId, quantity });
    }
  }
  return items;
}

function readPromotionItems(container: ParentNode): ItemInput[] {
  const totals = new Map<number, number>();
  for (const item of readItemRows(container)) {
    totals.set(item.presentation_id, (totals.get(item.presentation_id) ?? 0) + item.quantity);
  }
  return Array.from(totals, ([presentation_id, quantity]) => ({ presentation_id, quantity }));
}

function presentationLabel(presentation: Presentation, product: Product | undefined): string {
  const productName = product?.name ?? 'Producto eliminado';
  const states: string[] = [];
  if (!presentation.is_active) states.push('(oculta)');
  else if (!presentation.is_available) states.push('(no disponible)');
  if (product) {
    if (!product.is_active) states.push('(producto oculto)');
    else if (!product.is_available) states.push('(producto no disponible)');
  }
  const suffix = states.length > 0 ? ` ${states.join(' ')}` : '';
  return `${productName} — ${presentation.name} · ${formatPrice(presentation.price)}${suffix}`;
}

async function loadPresentationOptions(
  businessId: number,
  selectedIds: number[],
): Promise<PresentationOptionSets> {
  const [presentations, products] = await Promise.all([
    listPresentations(businessId),
    listProducts(businessId),
  ]);
  const productById = new Map(products.map((product) => [product.id, product]));
  const priceByPresentation = new Map<number, number>();
  for (const presentation of presentations) {
    priceByPresentation.set(presentation.id, Number(presentation.price));
  }

  const grouped = new Map<number, Presentation[]>();
  for (const presentation of presentations) {
    const list = grouped.get(presentation.product_id) ?? [];
    list.push(presentation);
    grouped.set(presentation.product_id, list);
  }
  const ordered: Presentation[] = [];
  for (const product of products) {
    const own = grouped.get(product.id);
    if (own) {
      ordered.push(...own);
      grouped.delete(product.id);
    }
  }
  for (const own of grouped.values()) ordered.push(...own);

  const toOption = (presentation: Presentation): SelectOption => {
    const product = productById.get(presentation.product_id);
    return {
      value: String(presentation.id),
      label: presentationLabel(presentation, product),
      productGroup: product?.name ?? 'Otros',
    };
  };
  const selected = new Set(selectedIds);
  const all = ordered
    .filter((presentation) => presentation.is_active || selected.has(presentation.id))
    .map(toOption);
  const active = ordered.filter((presentation) => presentation.is_active).map(toOption);
  return { all, active, priceByPresentation };
}

async function loadInitialItems(promotion: Promotion, businessId: number): Promise<ItemInput[]> {
  const { data, error } = await supabase
    .from('promotion_items')
    .select('presentation_id, quantity')
    .eq('promotion_id', promotion.id)
    .eq('business_id', businessId);
  if (error) throw error;
  return (data ?? []) as ItemInput[];
}

function buildForm(
  promotion: Promotion | null,
  presentationOptions: PresentationOptionSets,
  initialItems: ItemInput[],
): HTMLFormElement {
  const form = h('form', {});
  const name = textInput('name', promotion?.name ?? null);
  name.required = true;
  const price = numberInput('price', promotion?.price ?? null, 0, 'any', MAX_PRICE);
  price.required = true;

  form.append(formErrorMessage());
  if (presentationOptions.all.length === 0) {
    form.append(
      message('error', 'Primero creá presentaciones activas para poder armar una promoción.'),
    );
  }

  form.append(
    h('p', { class: 'hint' }, 'Los campos con * son obligatorios.'),
    labeledField('Nombre', name),
    labeledField('Descripción', textareaInput('description', promotion?.description ?? null)),
    labeledField('Precio', price),
    labeledBlock('Días (sin marcar = todos)', daysEditor(promotion?.days ?? [])),
    labeledBlock(
      'Presentaciones incluidas',
      itemsEditor(presentationOptions, initialItems, presentationOptions.priceByPresentation),
    ),
    checkboxField('is_active', 'Activa', promotion?.is_active ?? true),
    checkboxField('is_available', 'Disponible', promotion?.is_available ?? true),
    formActions(),
  );
  return form;
}

export async function mountPromotions(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;

  await createCrudSection<PromotionRow, PromotionPayload>({
    title: 'Promociones',
    addLabel: 'Nueva promoción',
    editLabel: 'Editar promoción',
    emptyLabel: 'No hay promociones todavía.',
    entityLabel: 'promoción',
    entityPlural: 'promociones',
    entityArticle: 'la',
    table: TABLE,
    columns: [
      { label: 'Nombre', className: 'table__cell--name' },
      { label: 'Precio', className: 'table__cell--summary', align: 'end' },
      { label: 'Días', className: 'table__cell--summary' },
      {
        label: 'Estado',
        className: 'table__cell--status',
        hint: {
          label: 'Qué significa el estado de la promoción',
          lines: [
            'Disponible: activa y vendible hoy.',
            'No disponible: fuera de sus días o con ítems no vendibles.',
            'Oculto: la ocultaste o alguna de sus presentaciones está oculta.',
            'Borrador: sin ítems todavía.',
          ],
        },
      },
      { label: 'Acciones', className: 'table__cell--actions' },
    ],
    list: (id) => listPromotions(id),
    cells: (promotion) => {
      const nameCell = h(
        'div',
        {},
        h('div', { class: 'table__card-header' }, h('span', { class: 'table__primary' }, promotion.name)),
        h(
          'div',
          { class: 'table__summary' },
          h(
            'span',
            { class: 'table__meta' },
            `${promotion.itemCount} ${promotion.itemCount === 1 ? 'ítem' : 'ítems'}`,
          ),
        ),
      );
      const priceCell = h(
        'div',
        { class: 'table__summary' },
        h('span', {}, formatPrice(promotion.price)),
      );
      if (promotion.referencePrice > 0) {
        priceCell.append(
          h('span', { class: 'table__meta' }, `Antes ${formatPrice(promotion.referencePrice)}`),
        );
      }
      return [
        { content: nameCell },
        { content: priceCell },
        { content: h('div', { class: 'table__summary' }, daysSummary(promotion.days)) },
        { content: statusContent(promotion.status) },
      ];
    },
    buildForm: async (promotion) => {
      const initialItems = promotion ? await loadInitialItems(promotion, businessId) : [];
      const presentationOptions = await loadPresentationOptions(
        businessId,
        initialItems.map((item) => item.presentation_id),
      );
      return buildForm(promotion, presentationOptions, initialItems);
    },
    readPayload: (form) => ({
      name: readString(form, 'name'),
      description: readOptionalString(form, 'description'),
      days: readDays(form),
      price: readNumber(form, 'price'),
      ...readState(form),
    }),
    canActivate: (promotion) =>
      promotion.itemCount === 0 ? 'Agregá al menos un ítem para mostrarla.' : null,
    errorContext: 'promotion-save',
    save: async ({ form, entity, businessId: bid, payload }) => {
      const priceControl = form.elements.namedItem('price');
      if (priceControl instanceof HTMLInputElement) {
        const price = Number(priceControl.value);
        if (!Number.isFinite(price) || price < 0 || price > MAX_PRICE) {
          showFormError(form, 'El precio debe ser un número entre 0 y 99.999.999.');
          priceControl.focus();
          return false;
        }
      }
      for (const qtyControl of form.querySelectorAll<HTMLInputElement>('.promo-item input[type="number"]')) {
        const quantity = Number(qtyControl.value);
        if (!Number.isInteger(quantity) || quantity <= 0 || quantity > MAX_QUANTITY) {
          showFormError(form, 'La cantidad debe ser un número entero entre 1 y 9.999.');
          qtyControl.focus();
          return false;
        }
      }
      const items = readPromotionItems(form).map((item) => ({
        presentation_id: item.presentation_id,
        quantity: item.quantity,
      }));
      if (payload.is_active && items.length === 0) {
        showFormError(form, 'Una promoción activa debe incluir al menos una presentación.');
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
      `¿Borrar la promoción "${promotion.name}"? Se borrarán sus ítems.`,
  })(root, ctx);
}

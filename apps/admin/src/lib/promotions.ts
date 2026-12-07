import { createCrudSection } from './crud';
import { supabase } from './supabase';
import { stateBadge, statusContent } from './table-cells';
import { h, message } from './ui';
import {
  showFormError,
  labeledField,
  labeledBlock,
  textInput,
  numberInput,
  textareaInput,
  checkboxField,
  formActions,
  formErrorMessage,
  readString,
  readOptionalString,
  readNumber,
  readState,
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

interface PresentationEntry {
  presentation: Presentation;
  productName: string;
  productSuffix: string;
  categoryName: string;
}

interface PresentationOptionSets {
  entries: PresentationEntry[];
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

function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/* En el picker el badge es excepcional: las filas disponibles quedan limpias
   (menos ruido); ámbar/rojo marcan lo que no se vende. */
function pickerStateBadge(presentation: Presentation): HTMLElement | null {
  if (!presentation.is_active) return stateBadge('hidden', 'Oculta');
  if (!presentation.is_available) return stateBadge('unavailable', 'No disponible');
  return null;
}

function productSuffix(product: Product | undefined): string {
  if (!product) return '';
  if (!product.is_active) return ' (producto oculto)';
  if (!product.is_available) return ' (producto no disponible)';
  return '';
}

function itemsEditor(
  presentationOptions: PresentationOptionSets,
  initial: ItemInput[],
  priceByPresentation: Map<number, number>,
): HTMLElement | null {
  if (presentationOptions.entries.length === 0) return null;

  const initialQty = new Map(initial.map((item) => [item.presentation_id, item.quantity]));
  const filter = h('input', {
    class: 'field__input',
    type: 'search',
    placeholder: 'Filtrar por producto, presentación o categoría…',
    'aria-label': 'Filtrar presentaciones',
  });
  const list = h('div', { class: 'promo-picker__list' });
  const sum = h('p', { class: 'form__status' });

  function updateSum(): void {
    const total = promotionReferencePrice(
      readPromotionItems(list),
      (id) => priceByPresentation.get(id),
    );
    sum.textContent = `Suma de partes: ${formatPrice(total)}`;
  }

  const groups = new Map<number, HTMLElement>();
  for (const {
    presentation,
    productName,
    productSuffix: suffix,
    categoryName,
  } of presentationOptions.entries) {
    let group = groups.get(presentation.product_id);
    if (!group) {
      group = h('div', {
        class: 'promo-picker__group',
        'data-name': normalizeText(`${productName} ${categoryName}`),
      });
      const title = h('p', { class: 'promo-picker__group-title' }, productName);
      if (categoryName) {
        title.append(h('span', { class: 'promo-picker__group-category' }, ` — ${categoryName}`));
      }
      if (suffix) title.append(suffix);
      group.append(title);
      groups.set(presentation.product_id, group);
      list.append(group);
    }

    const id = presentation.id;
    const checkboxId = `promo-item-${id}`;
    const checked = initialQty.has(id);
    const checkbox = h('input', {
      type: 'checkbox',
      name: 'promo-item',
      value: String(id),
      id: checkboxId,
    });
    checkbox.checked = checked;
    if (!presentation.is_active && !checked) checkbox.disabled = true;
    const qty = numberInput(`promo-qty-${id}`, initialQty.get(id) ?? 1, 1, '1', MAX_QUANTITY);
    qty.setAttribute('aria-label', `Cantidad de ${presentation.name}`);
    qty.disabled = !checkbox.checked;
    checkbox.addEventListener('change', () => {
      qty.disabled = !checkbox.checked;
      updateSum();
    });
    qty.addEventListener('input', updateSum);
    const row = h('div', {
      class: 'promo-picker__row',
      'data-name': normalizeText(presentation.name),
    });
    const badge = pickerStateBadge(presentation);
    row.append(
      checkbox,
      h(
        'label',
        { class: 'promo-picker__label', for: checkboxId },
        `${presentation.name} · ${formatPrice(presentation.price)}`,
      ),
      ...(badge ? [badge] : []),
      qty,
    );
    group.append(row);
  }

  filter.addEventListener('input', () => {
    const query = normalizeText(filter.value);
    for (const group of list.querySelectorAll<HTMLElement>('.promo-picker__group')) {
      const groupName = group.getAttribute('data-name') ?? '';
      let visible = 0;
      for (const row of group.querySelectorAll<HTMLElement>('.promo-picker__row')) {
        const haystack = `${groupName} ${row.getAttribute('data-name') ?? ''}`;
        const match = query === '' || haystack.includes(query);
        row.hidden = !match;
        if (match) visible += 1;
      }
      group.hidden = visible === 0;
    }
  });

  updateSum();

  const element = h('div', { class: 'promo-picker' });
  element.append(filter, list, sum);
  return element;
}

function readPromotionItems(container: ParentNode): ItemInput[] {
  const items: ItemInput[] = [];
  for (const checkbox of container.querySelectorAll<HTMLInputElement>(
    'input[name="promo-item"]:checked',
  )) {
    const presentationId = Number(checkbox.value);
    const qtyInput = checkbox
      .closest('.promo-picker__row')
      ?.querySelector<HTMLInputElement>('input[type="number"]');
    const quantity = Number(qtyInput?.value ?? '');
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

async function loadPresentationOptions(
  businessId: number,
  selectedIds: number[],
): Promise<PresentationOptionSets> {
  const [presentations, products, categories] = await Promise.all([
    listPresentations(businessId),
    listProducts(businessId),
    listCategories(businessId),
  ]);
  const productById = new Map(products.map((product) => [product.id, product]));
  const categoryById = new Map(categories.map((category) => [category.id, category]));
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

  const selected = new Set(selectedIds);
  const entries = ordered
    .filter((presentation) => presentation.is_active || selected.has(presentation.id))
    .map((presentation) => {
      const product = productById.get(presentation.product_id);
      const category =
        product?.category_id == null ? undefined : categoryById.get(product.category_id);
      return {
        presentation,
        productName: product?.name ?? 'Producto eliminado',
        productSuffix: productSuffix(product),
        categoryName: category?.name ?? '',
      };
    });
  return { entries, priceByPresentation };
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
  if (presentationOptions.entries.length === 0) {
    form.append(
      message('error', 'Primero creá presentaciones activas para poder armar una promoción.'),
    );
  }

  form.append(
    h('p', { class: 'hint' }, 'Los campos con * son obligatorios.'),
    labeledField('Nombre', name),
    labeledField('Descripción', textareaInput('description', promotion?.description ?? null)),
    labeledBlock('Días (sin marcar = todos)', daysEditor(promotion?.days ?? [])),
  );

  const itemsBlock = itemsEditor(
    presentationOptions,
    initialItems,
    presentationOptions.priceByPresentation,
  );
  if (itemsBlock) {
    form.append(labeledBlock('Presentaciones incluidas', itemsBlock));
  }

  form.append(
    labeledField('Precio', price),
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
      for (const qtyControl of form.querySelectorAll<HTMLInputElement>(
        '.promo-picker__row input[type="number"]:not(:disabled)',
      )) {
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

import { getCategoryStatus } from './category-status';
import { createCrudSection } from './crud';
import type { CrudHelpers } from './crud';
import { formatError } from './errors';
import { findPublicPromotionsFor, promotionsWarning } from './promotion-references';
import { requestCategoryFilter } from './product-filters';
import { supabase } from './supabase';
import { statusContent } from './table-cells';
import { h, reorderCell } from './ui';
import { tags } from '@carta/ui/icons';
import {
  labeledField,
  textInput,
  textareaInput,
  checkboxField,
  formActions,
  formErrorMessage,
  readString,
  readOptionalString,
  readState,
} from './form';
import type { AppContext, Category } from './types';

const TABLE = 'categories';
/** Etiqueta de la columna Orden; se reusa en el footer mobile. */
const ORDER_LABEL = 'Orden';

interface CategoryPayload {
  name: string;
  description: string | null;
  is_active: boolean;
  is_available: boolean;
}

export interface CategoryRow extends Category {
  productCount: number;
  /** Productos que se ven hoy (activos con ≥1 presentación activa): los que
      dejarán de verse al ocultar la categoría. */
  visibleCount: number;
  /** Productos en venta hoy (activos, disponibles, con ≥1 presentación activa
      y disponible): los que dejarán de venderse al no disponer la categoría. */
  sellingCount: number;
}

export async function listCategories(businessId: number): Promise<CategoryRow[]> {
  const [categoriesRes, productsRes, presentationsRes] = await Promise.all([
    supabase
      .from(TABLE)
      .select('id, business_id, name, description, sort_order, is_active, is_available')
      .eq('business_id', businessId)
      .order('sort_order')
      .order('name'),
    supabase
      .from('products')
      .select('id, category_id, is_active, is_available')
      .eq('business_id', businessId),
    supabase
      .from('presentations')
      .select('product_id, is_active, is_available')
      .eq('business_id', businessId),
  ]);
  if (categoriesRes.error) throw categoriesRes.error;
  if (productsRes.error) throw productsRes.error;
  if (presentationsRes.error) throw presentationsRes.error;

  // Ventas posibles por producto: con una presentación activa se ve; con una
  // activa y disponible además se vende.
  const anyActivePresentation = new Set<number>();
  const anySellablePresentation = new Set<number>();
  for (const row of (presentationsRes.data ?? []) as {
    product_id: number;
    is_active: boolean;
    is_available: boolean;
  }[]) {
    if (!row.is_active) continue;
    anyActivePresentation.add(row.product_id);
    if (row.is_available) anySellablePresentation.add(row.product_id);
  }

  const totals = new Map<number, number>();
  const visibleCounts = new Map<number, number>();
  const sellingCounts = new Map<number, number>();
  for (const row of (productsRes.data ?? []) as {
    id: number;
    category_id: number | null;
    is_active: boolean;
    is_available: boolean;
  }[]) {
    if (row.category_id == null) continue;
    totals.set(row.category_id, (totals.get(row.category_id) ?? 0) + 1);
    if (!row.is_active) continue;
    if (!anyActivePresentation.has(row.id)) continue;
    visibleCounts.set(row.category_id, (visibleCounts.get(row.category_id) ?? 0) + 1);
    if (row.is_available && anySellablePresentation.has(row.id)) {
      sellingCounts.set(row.category_id, (sellingCounts.get(row.category_id) ?? 0) + 1);
    }
  }

  return ((categoriesRes.data ?? []) as Category[]).map((category) => ({
    ...category,
    productCount: totals.get(category.id) ?? 0,
    visibleCount: visibleCounts.get(category.id) ?? 0,
    sellingCount: sellingCounts.get(category.id) ?? 0,
  }));
}

function buildForm(category: Category | null): HTMLFormElement {
  const form = h('form', {});
  const name = textInput('name', category?.name ?? null);
  name.required = true;
    form.append(
      formErrorMessage(),
      h('p', { class: 'hint' }, 'Los campos con * son obligatorios.'),
      labeledField('Nombre', name),
    labeledField('Descripción', textareaInput('description', category?.description ?? null)),
    checkboxField('is_active', 'Activa', category?.is_active ?? true),
    checkboxField('is_available', 'Disponible', category?.is_available ?? true),
    h('p', { class: 'hint' }, 'Si la categoría no está disponible, sus productos dejan de venderse, aunque estén disponibles.'),
    formActions(),
  );
  return form;
}

export async function mountCategories(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  let reordering = false;

  async function moveCategory(
    category: CategoryRow,
    from: number,
    delta: -1 | 1,
    helpers: CrudHelpers<CategoryRow>,
  ): Promise<void> {
    if (reordering) return;
    const to = from + delta;
    if (to < 0 || to >= helpers.rows.length) return;
    reordering = true;
    try {
      const next = [...helpers.rows];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      // Swap optimista: se pinta ya; el rpc persiste y, si falla, reload
      // restaura el orden real del servidor.
      helpers.applyRows(next, { id: category.id, dir: delta < 0 ? 'up' : 'down' });
      const { error } = await supabase.rpc('reorder_category', {
        p_category_id: category.id,
        p_target_index: to,
      });
      if (error) throw error;
    } catch (error) {
      console.error('[admin:category-reorder]', error);
      await helpers.reload();
      helpers.showError(formatError(error, 'category-reorder'));
    } finally {
      reordering = false;
    }
  }

  await createCrudSection<CategoryRow, CategoryPayload>({
    title: 'Categorías',
    icon: tags,
    addLabel: 'Nueva categoría',
    editLabel: 'Editar categoría',
    emptyLabel: 'No hay categorías todavía.',
    entityLabel: 'categoría',
    entityPlural: 'categorías',
    entityArticle: 'la',
    table: TABLE,
    columns: [
      { label: 'Nombre', className: 'table__cell--name' },
      { label: ORDER_LABEL, className: 'table__cell--summary table__cell--order' },
      {
        label: 'Estado',
        className: 'table__cell--status',
        hint: {
          label: 'Qué significa el estado de la categoría',
          lines: [
            'Disponible: visible y a la venta.',
            'No disponible: activa, sin venta.',
            'Oculta: no aparece en el sitio (tampoco sus productos).',
            'Si la categoría no está disponible, sus productos dejan de venderse, aunque estén disponibles.',
          ],
        },
      },
      { label: 'Acciones', className: 'table__cell--actions' },
    ],
    list: (id) => listCategories(id),
    cells: (category, { rows, reload, applyRows, showError }) => {
      const index = rows.findIndex((row) => row.id === category.id);
      const countText = `${category.productCount} ${category.productCount === 1 ? 'producto' : 'productos'}`;
      const productCountButton = h(
        'button',
        {
          class: 'table__meta table__meta--link',
          type: 'button',
          'aria-label': `Ver ${countText} de "${category.name}"`,
        },
        countText,
      );
      productCountButton.addEventListener('click', () => {
        requestCategoryFilter(category.id);
        void ctx.goto?.('products');
      });
      const nameCell = h(
        'div',
        { class: 'table__name-block' },
        h('div', { class: 'table__card-header' }, h('span', { class: 'table__primary' }, category.name)),
        h('div', { class: 'table__summary' }, productCountButton),
      );
      const orderCell = h(
        'div',
        { class: 'table__summary' },
        h('span', { class: 'table__meta table__order-label', 'aria-hidden': 'true' }, ORDER_LABEL),
        h('span', { class: 'table__meta' }, `${index + 1} de ${rows.length}`),
        reorderCell({
          label: category.name,
          isFirst: index <= 0,
          isLast: index === rows.length - 1,
          onMove: (delta) => void moveCategory(category, index, delta, { rows, reload, applyRows, showError }),
        }),
      );
      return [
        { content: nameCell, rowId: category.id },
        { content: orderCell },
        { content: statusContent(getCategoryStatus(category)) },
      ];
    },
    buildForm: (category) => buildForm(category),
    readPayload: (form) => ({
      name: readString(form, 'name'),
      description: readOptionalString(form, 'description'),
      ...readState(form),
    }),
    confirmDeactivate: async (category) => {
      const promotionNames = await findPublicPromotionsFor(businessId, {
        kind: 'category',
        id: category.id,
      });
      // Conteo de productos que hoy se ven (visibleCount): ocultos y
      // borradores no se ven aunque estén activos.
      const n = category.visibleCount;
      const affected =
        n === 0
          ? 'No afecta a ningún producto.'
          : n === 1
            ? 'Dejará de verse 1 producto.'
            : `Dejarán de verse ${n} productos.`;
      const warning = promotionsWarning(promotionNames);
      return `¿Ocultar la categoría "${category.name}"? ${affected}${warning ? ` ${warning}` : ''}`;
    },
    confirmAvailability: (category, available) => {
      if (available) return null;
      // Conteo de productos en venta hoy (sellingCount): lo que realmente
      // deja de venderse, no el total de la categoría.
      const n = category.sellingCount;
      const affected =
        n === 0
          ? 'No hay productos en venta.'
          : n === 1
            ? '1 producto dejará de venderse mientras esté así.'
            : `${n} productos dejarán de venderse mientras esté así.`;
      return `¿Marcar no disponible la categoría "${category.name}"? ${affected}`;
    },
    afterDelete: async (_category, deletedBusinessId) => {
      const { error } = await supabase.rpc('normalize_product_order', {
        p_business_id: deletedBusinessId,
        p_category_id: null,
        p_by_name: true,
      });
      if (error) throw error;
    },
    deleteMessage: (category) => {
      const base = `¿Borrar la categoría "${category.name}"? Los productos quedarán sin categoría.`;
      const republish =
        !category.is_active && category.visibleCount > 0
          ? ' Al borrarla, sus productos activos pasarán a "Sin categoría" y podrían volver a publicarse junto con sus promociones.'
          : '';
      return `${base}${republish}`;
    },
  })(root, ctx);
}

import { getCategoryStatus } from './category-status';
import { createCrudSection } from './crud';
import type { CrudHelpers } from './crud';
import { formatError } from './errors';
import { requestCategoryFilter } from './product-filters';
import { supabase } from './supabase';
import { statusContent } from './table-cells';
import { h, reorderCell } from './ui';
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

interface CategoryPayload {
  name: string;
  description: string | null;
  is_active: boolean;
  is_available: boolean;
}

export interface CategoryRow extends Category {
  productCount: number;
}

export async function listCategories(businessId: number): Promise<CategoryRow[]> {
  const [categoriesRes, productsRes] = await Promise.all([
    supabase
      .from(TABLE)
      .select('id, business_id, name, description, sort_order, is_active, is_available')
      .eq('business_id', businessId)
      .order('sort_order')
      .order('name'),
    supabase.from('products').select('category_id').eq('business_id', businessId),
  ]);
  if (categoriesRes.error) throw categoriesRes.error;
  if (productsRes.error) throw productsRes.error;

  const counts = new Map<number, number>();
  for (const row of (productsRes.data ?? []) as { category_id: number | null }[]) {
    if (row.category_id == null) continue;
    counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);
  }

  return ((categoriesRes.data ?? []) as Category[]).map((category) => ({
    ...category,
    productCount: counts.get(category.id) ?? 0,
  }));
}

function buildForm(category: Category | null): HTMLFormElement {
  const form = h('form', { class: 'modal__form' });
  const name = textInput('name', category?.name ?? null);
  name.required = true;
  form.append(
    formErrorMessage(),
    labeledField('Nombre', name),
    labeledField('Descripción', textareaInput('description', category?.description ?? null)),
    checkboxField('is_active', 'Activa', category?.is_active ?? true),
    checkboxField('is_available', 'Disponible', category?.is_available ?? true),
    formActions(),
  );
  return form;
}

export async function mountCategories(root: HTMLElement, ctx: AppContext): Promise<void> {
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
      window.alert(formatError(error, 'category-reorder'));
      await helpers.reload();
    } finally {
      reordering = false;
    }
  }

  await createCrudSection<CategoryRow, CategoryPayload>({
    title: 'Categorías',
    addLabel: 'Nueva categoría',
    editLabel: 'Editar categoría',
    emptyLabel: 'No hay categorías todavía.',
    entityLabel: 'categoría',
    entityPlural: 'categorías',
    table: TABLE,
    columns: [
      { label: 'Nombre', className: 'table__cell--name' },
      { label: 'Orden', className: 'table__cell--summary' },
      {
        label: 'Estado',
        className: 'table__cell--status',
        hint: {
          label: 'Qué significa el estado de la categoría',
          lines: [
            'Disponible: visible y a la venta.',
            'No disponible: activa, sin venta.',
            'Oculta: no aparece en el sitio (tampoco sus productos).',
          ],
        },
      },
      { label: 'Acciones', className: 'table__cell--actions' },
    ],
    list: (id) => listCategories(id),
    cells: (category, { rows, reload, applyRows }) => {
      const index = rows.findIndex((row) => row.id === category.id);
      const productCountButton = h(
        'button',
        {
          class: 'table__meta table__meta--link',
          type: 'button',
          'aria-label': `Ver productos de "${category.name}"`,
        },
        `${category.productCount} ${category.productCount === 1 ? 'producto' : 'productos'}`,
      );
      productCountButton.addEventListener('click', () => {
        requestCategoryFilter(category.id);
        void ctx.goto?.('products');
      });
      const nameCell = h(
        'div',
        {},
        h('div', { class: 'table__card-header' }, h('span', { class: 'table__primary' }, category.name)),
        h('div', { class: 'table__summary' }, productCountButton),
      );
      const orderCell = h(
        'div',
        { class: 'table__summary' },
        h('span', { class: 'table__meta' }, `${index + 1} de ${rows.length}`),
        reorderCell({
          label: category.name,
          isFirst: index <= 0,
          isLast: index === rows.length - 1,
          onMove: (delta) => void moveCategory(category, index, delta, { rows, reload, applyRows }),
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
    confirmDeactivate: (category) =>
      `¿Desactivar la categoría "${category.name}"? Dejará de verse en el sitio junto con sus productos.`,
    afterDelete: async (_category, deletedBusinessId) => {
      const { error } = await supabase.rpc('normalize_product_order', {
        p_business_id: deletedBusinessId,
        p_category_id: null,
        p_by_name: true,
      });
      if (error) throw error;
    },
    deleteMessage: (category) =>
      `¿Borrar la categoría "${category.name}"? Los productos quedarán sin categoría.`,
  })(root, ctx);
}

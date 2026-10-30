import { createCrudSection } from './crud';
import { formatError } from './errors';
import { supabase } from './supabase';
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
  readBoolean,
} from './form';
import type { AppContext, Category } from './types';

const TABLE = 'categories';

interface CategoryPayload {
  name: string;
  description: string | null;
  is_active: boolean;
  is_available: boolean;
}

export async function listCategories(businessId: number): Promise<Category[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('id, business_id, name, description, sort_order, is_active, is_available')
    .eq('business_id', businessId)
    .order('sort_order')
    .order('name');
  if (error) throw error;
  return (data ?? []) as Category[];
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
    category: Category,
    newIndex: number,
    reload: () => Promise<void>,
  ): Promise<void> {
    if (reordering) return;
    reordering = true;
    try {
      const { error } = await supabase.rpc('reorder_category', {
        p_category_id: category.id,
        p_target_index: newIndex,
      });
      if (error) throw error;
    } catch (error) {
      console.error('[admin:category-reorder]', error);
      window.alert(formatError(error, 'category-reorder'));
    } finally {
      reordering = false;
      await reload();
    }
  }

  await createCrudSection<Category, CategoryPayload>({
    title: 'Categorías',
    addLabel: 'Nueva categoría',
    editLabel: 'Editar categoría',
    emptyLabel: 'No hay categorías todavía.',
    table: TABLE,
    columns: ['Nombre', 'Orden', 'Activa', 'Disponible', 'Acciones'],
    list: (id) => listCategories(id),
    cells: (category, { rows, reload }) => {
      const index = rows.findIndex((row) => row.id === category.id);
      return [
        h('td', {}, category.name),
        h(
          'td',
          {},
          reorderCell({
            label: category.name,
            isFirst: index <= 0,
            isLast: index === rows.length - 1,
            onMove: (delta) => void moveCategory(category, index + delta, reload),
          }),
        ),
        h('td', {}, category.is_active ? 'Sí' : 'No'),
        h('td', {}, category.is_available ? 'Sí' : 'No'),
      ];
    },
    buildForm: (category) => buildForm(category),
    readPayload: (form) => ({
      name: readString(form, 'name'),
      description: readOptionalString(form, 'description'),
      is_active: readBoolean(form, 'is_active'),
      is_available: readBoolean(form, 'is_available'),
    }),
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

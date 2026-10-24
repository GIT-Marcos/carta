import '@/components/ImageField';
import { ALLERGENS, DIETARY_TAGS } from '@pedidos/core';
import { createCrudSection } from './crud';
import { formatError } from './errors';
import { supabase } from './supabase';
import { h, imageField, reorderCell } from './ui';
import {
  labeledField,
  labeledBlock,
  textInput,
  textareaInput,
  checkboxField,
  checkboxGroup,
  selectField,
  formActions,
  formErrorMessage,
  readString,
  readOptionalString,
  readId,
  readBoolean,
  readValues,
  type SelectOption,
} from './form';
import { listCategories } from './categories';
import { mountProductOptions } from './product-options';
import type { AppContext, Category, Product } from './types';

const TABLE = 'products';

interface ProductPayload {
  category_id: number | null;
  name: string;
  description: string | null;
  dietary_tags: string[];
  allergens: string[];
  is_active: boolean;
  is_available: boolean;
}

export async function listProducts(businessId: number): Promise<Product[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select(
      'id, business_id, category_id, name, description, image_path, dietary_tags, allergens, sort_order, is_active, is_available',
    )
    .eq('business_id', businessId)
    .order('sort_order')
    .order('name');
  if (error) throw error;
  return (data ?? []) as Product[];
}

function categoryOptions(categories: Category[]): SelectOption[] {
  return [
    { value: '', label: 'Sin categoría' },
    ...categories.map((category) => ({ value: String(category.id), label: category.name })),
  ];
}

async function buildForm(
  product: Product | null,
  categories: Category[],
  businessId: number,
): Promise<HTMLFormElement> {
  const form = h('form', { class: 'modal__form' });
  const name = textInput('name', product?.name ?? null);
  name.required = true;
  form.append(
    formErrorMessage(),
    labeledField('Nombre', name),
    labeledField(
      'Categoría',
      selectField(
        'category_id',
        categoryOptions(categories),
        product?.category_id != null ? String(product.category_id) : '',
      ),
    ),
    labeledField('Descripción', textareaInput('description', product?.description ?? null)),
    labeledBlock('Etiquetas dietarias', checkboxGroup('dietary_tags', DIETARY_TAGS, product?.dietary_tags ?? [])),
    labeledBlock('Alérgenos', checkboxGroup('allergens', ALLERGENS, product?.allergens ?? [])),
    checkboxField('is_active', 'Activo', product?.is_active ?? true),
    checkboxField('is_available', 'Disponible', product?.is_available ?? true),
  );
  if (product) {
    form.append(
      labeledBlock('Imagen', imageField('product', product.id, product.business_id, product.image_path, product.name)),
    );
    const optionsRoot = h('div', { class: 'field' });
    form.append(optionsRoot);
    await mountProductOptions(optionsRoot, product.id, businessId);
  }
  form.append(formActions());
  return form;
}

export async function mountProducts(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  const categoryName = new Map<number, string>();
  let reordering = false;

  async function moveProduct(
    product: Product,
    newIndex: number,
    reload: () => Promise<void>,
  ): Promise<void> {
    if (reordering) return;
    reordering = true;
    try {
      const { error } = await supabase.rpc('reorder_product', {
        p_product_id: product.id,
        p_new_index: newIndex,
      });
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    } finally {
      reordering = false;
      await reload();
    }
  }

  await createCrudSection<Product, ProductPayload>({
    title: 'Productos',
    addLabel: 'Nuevo producto',
    editLabel: 'Editar producto',
    emptyLabel: 'No hay productos todavía.',
    table: TABLE,
    columns: ['Nombre', 'Categoría', 'Orden', 'Activo', 'Disponible', 'Acciones'],
    list: async (id) => {
      const [products, categories] = await Promise.all([listProducts(id), listCategories(id)]);
      categoryName.clear();
      const categoryRank = new Map<number, number>();
      categories.forEach((category, index) => {
        categoryName.set(category.id, category.name);
        categoryRank.set(category.id, index);
      });
      const rankOf = (categoryId: number | null): number =>
        categoryId == null ? categories.length : (categoryRank.get(categoryId) ?? categories.length);
      return products.sort((a, b) => {
        const byCategory = rankOf(a.category_id) - rankOf(b.category_id);
        if (byCategory !== 0) return byCategory;
        if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
        return a.name.localeCompare(b.name, 'es');
      });
    },
    cells: (product, { rows, reload }) => {
      const scope = rows.filter((row) => row.category_id === product.category_id);
      const index = scope.findIndex((row) => row.id === product.id);
      return [
        h('td', {}, product.name),
        h(
          'td',
          {},
          product.category_id != null ? (categoryName.get(product.category_id) ?? '—') : '—',
        ),
        h(
          'td',
          {},
          reorderCell({
            label: product.name,
            isFirst: index <= 0,
            isLast: index === scope.length - 1,
            onMove: (delta) => void moveProduct(product, index + delta, reload),
          }),
        ),
        h('td', {}, product.is_active ? 'Sí' : 'No'),
        h('td', {}, product.is_available ? 'Sí' : 'No'),
      ];
    },
    buildForm: async (product) => {
      let categories: Category[] = [];
      try {
        categories = await listCategories(businessId);
      } catch {
        categories = [];
      }
      return buildForm(product, categories, businessId);
    },
    readPayload: (form) => ({
      category_id: readId(form, 'category_id'),
      name: readString(form, 'name'),
      description: readOptionalString(form, 'description'),
      dietary_tags: readValues(form, 'dietary_tags'),
      allergens: readValues(form, 'allergens'),
      is_active: readBoolean(form, 'is_active'),
      is_available: readBoolean(form, 'is_available'),
    }),
    afterDelete: async (product, deletedBusinessId) => {
      const { error } = await supabase.rpc('reindex_products', {
        p_business_id: deletedBusinessId,
        p_category_id: product.category_id,
      });
      if (error) throw error;
    },
    deleteMessage: (product) =>
      `¿Borrar el producto "${product.name}"? Se borrarán sus variantes.`,
  })(root, ctx);
}

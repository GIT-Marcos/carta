import '@/components/ImageField';
import { supabase } from './supabase';
import { formatError } from './errors';
import { h, clear, confirmDelete, createTable, showFormDialog, imageField } from './ui';
import {
  labeledField,
  labeledBlock,
  textInput,
  textareaInput,
  checkboxField,
  selectField,
  formActions,
  formErrorMessage,
  showFormError,
  clearFormError,
  readString,
  readOptionalString,
  readId,
  readBoolean,
  type SelectOption,
} from './form';
import { listCategories } from './categories';
import type { AppContext, Category, Product } from './types';

const TABLE = 'products';

interface ProductPayload {
  business_id: number;
  category_id: number | null;
  name: string;
  description: string | null;
  is_active: boolean;
  is_available: boolean;
}

export async function listProducts(businessId: number): Promise<Product[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('id, business_id, category_id, name, description, image_path, is_active, is_available')
    .eq('business_id', businessId)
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

function buildForm(product: Product | null, categories: Category[]): HTMLFormElement {
  const form = h('form', { class: 'modal__form' });
  const name = textInput('name', product?.name ?? null);
  name.required = true;
  form.append(
    formErrorMessage(),
    labeledField('Nombre', name),
    labeledField(
      'Categoría',
      selectField('category_id', categoryOptions(categories), product?.category_id != null ? String(product.category_id) : ''),
    ),
    labeledField('Descripción', textareaInput('description', product?.description ?? null)),
    checkboxField('is_active', 'Activo', product?.is_active ?? true),
    checkboxField('is_available', 'Disponible', product?.is_available ?? true),
  );
  if (product) {
    form.append(labeledBlock('Imagen', imageField('product', product.id, product.business_id, product.image_path)));
  }
  form.append(formActions());
  return form;
}

export async function mountProducts(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;

  function linkButton(label: string, onClick: () => void, extra = ''): HTMLButtonElement {
    const button = h('button', { class: `btn btn--link ${extra}`, type: 'button' }, label);
    button.addEventListener('click', onClick);
    return button;
  }

  function renderHeader(onAdd: () => void): HTMLElement {
    const header = h('div', { class: 'section__header' });
    const addButton = h('button', { class: 'btn btn--primary', type: 'button' }, 'Nuevo producto');
    addButton.addEventListener('click', onAdd);
    header.append(h('h2', { class: 'section__title' }, 'Productos'), addButton);
    return header;
  }

  function rowActions(product: Product): HTMLElement {
    const wrap = h('div', { class: 'table__actions' });
    wrap.append(
      linkButton('Editar', () => void openForm(product)),
      linkButton(product.is_active ? 'Desactivar' : 'Activar', () => void toggle(product, 'is_active')),
      linkButton(
        product.is_available ? 'No disponible' : 'Disponible',
        () => void toggle(product, 'is_available'),
      ),
      linkButton('Borrar', () => void remove(product), 'btn--danger'),
    );
    return wrap;
  }

  async function reload(): Promise<void> {
    clear(root);
    const errorBox = h('p', { class: 'form__error', role: 'alert' });
    errorBox.hidden = true;

    let products: Product[];
    let categories: Category[];
    try {
      [products, categories] = await Promise.all([listProducts(businessId), listCategories(businessId)]);
    } catch (error) {
      root.append(renderHeader(() => void openForm(null)), errorBox);
      errorBox.textContent = formatError(error);
      errorBox.hidden = false;
      return;
    }

    const categoryName = new Map(categories.map((category) => [category.id, category.name]));
    const body =
      products.length === 0
        ? h('p', { class: 'empty' }, 'No hay productos todavía.')
        : createTable(
            ['Nombre', 'Categoría', 'Activo', 'Disponible', 'Acciones'],
            products.map((product) => [
              h('td', {}, product.name),
              h('td', {}, product.category_id != null ? (categoryName.get(product.category_id) ?? '—') : '—'),
              h('td', {}, product.is_active ? 'Sí' : 'No'),
              h('td', {}, product.is_available ? 'Sí' : 'No'),
              h('td', {}, rowActions(product)),
            ]),
          );

    root.append(renderHeader(() => void openForm(null)), errorBox, body);
  }

  async function openForm(product: Product | null): Promise<void> {
    let categories: Category[] = [];
    try {
      categories = await listCategories(businessId);
    } catch {
      categories = [];
    }

    const form = buildForm(product, categories);
    const dialog = showFormDialog(product ? 'Editar producto' : 'Nuevo producto', form);
    form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormError(form);
      const payload: ProductPayload = {
        business_id: businessId,
        category_id: readId(form, 'category_id'),
        name: readString(form, 'name'),
        description: readOptionalString(form, 'description'),
        is_active: readBoolean(form, 'is_active'),
        is_available: readBoolean(form, 'is_available'),
      };
      try {
        if (product) {
          const { error } = await supabase
            .from(TABLE)
            .update(payload)
            .eq('id', product.id)
            .eq('business_id', businessId);
          if (error) throw error;
        } else {
          const { error } = await supabase.from(TABLE).insert(payload);
          if (error) throw error;
        }
        dialog.close();
        await reload();
      } catch (error) {
        showFormError(form, formatError(error));
      }
    });
  }

  async function toggle(product: Product, field: 'is_active' | 'is_available'): Promise<void> {
    try {
      const { error } = await supabase
        .from(TABLE)
        .update({ [field]: !product[field] })
        .eq('id', product.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    }
    await reload();
  }

  async function remove(product: Product): Promise<void> {
    if (!confirmDelete(`¿Borrar el producto "${product.name}"? Se borrarán sus variantes.`)) {
      return;
    }
    try {
      const { error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', product.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    }
    await reload();
  }

  await reload();
}

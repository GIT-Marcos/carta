import '@/components/ImageField';
import { formatPrice } from '@pedidos/core';
import { supabase } from './supabase';
import { formatError } from './errors';
import { h, clear, confirmDelete, createTable, showFormDialog, imageField } from './ui';
import {
  labeledField,
  labeledBlock,
  textInput,
  numberInput,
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
import { listProducts } from './products';
import type { AppContext, Product, Variant, VariantUnit } from './types';

const TABLE = 'variants';
const UNITS: VariantUnit[] = ['unidad', 'kg', 'lt'];

interface VariantPayload {
  business_id: number;
  product_id: number | null;
  name: string;
  size: string | null;
  unit: string;
  price: number;
  is_active: boolean;
  is_available: boolean;
}

export async function listVariants(businessId: number): Promise<Variant[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('id, business_id, product_id, name, size, image_path, unit, price, is_active, is_available')
    .eq('business_id', businessId)
    .order('name');
  if (error) throw error;
  return (data ?? []) as Variant[];
}

function unitOptions(): SelectOption[] {
  return UNITS.map((unit) => ({ value: unit, label: unit }));
}

function buildForm(
  variant: Variant | null,
  products: Product[],
  productOptions: SelectOption[],
): HTMLFormElement {
  const form = h('form', { class: 'modal__form' });
  const name = textInput('name', variant?.name ?? null);
  name.required = true;
  const price = numberInput('price', variant?.price ?? null, 0);
  price.required = true;
  if (products.length === 0) {
    form.append(formErrorMessage(), h('p', { class: 'form__error' }, 'Primero creá un producto.'));
  } else {
    form.append(formErrorMessage());
  }
  const productSelect = selectField(
    'product_id',
    productOptions,
    variant?.product_id != null ? String(variant.product_id) : '',
  );
  productSelect.required = true;
  form.append(
    labeledField('Producto', productSelect),
    labeledField('Nombre', name),
    labeledField('Tamaño', textInput('size', variant?.size ?? null)),
    labeledField('Unidad', selectField('unit', unitOptions(), variant?.unit ?? 'unidad')),
    labeledField('Precio', price),
    checkboxField('is_active', 'Activa', variant?.is_active ?? true),
    checkboxField('is_available', 'Disponible', variant?.is_available ?? true),
  );
  if (variant) {
    form.append(labeledBlock('Imagen', imageField('variant', variant.id, variant.business_id, variant.image_path)));
  }
  form.append(formActions());
  return form;
}

export async function mountVariants(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;

  function linkButton(label: string, onClick: () => void, extra = ''): HTMLButtonElement {
    const button = h('button', { class: `btn btn--link ${extra}`, type: 'button' }, label);
    button.addEventListener('click', onClick);
    return button;
  }

  function renderHeader(onAdd: () => void): HTMLElement {
    const header = h('div', { class: 'section__header' });
    const addButton = h('button', { class: 'btn btn--primary', type: 'button' }, 'Nueva variante');
    addButton.addEventListener('click', onAdd);
    header.append(h('h2', { class: 'section__title' }, 'Variantes'), addButton);
    return header;
  }

  function rowActions(variant: Variant): HTMLElement {
    const wrap = h('div', { class: 'table__actions' });
    wrap.append(
      linkButton('Editar', () => void openForm(variant)),
      linkButton(variant.is_active ? 'Desactivar' : 'Activar', () => void toggle(variant, 'is_active')),
      linkButton(
        variant.is_available ? 'No disponible' : 'Disponible',
        () => void toggle(variant, 'is_available'),
      ),
      linkButton('Borrar', () => void remove(variant), 'btn--danger'),
    );
    return wrap;
  }

  async function reload(): Promise<void> {
    clear(root);
    const errorBox = h('p', { class: 'form__error', role: 'alert' });
    errorBox.hidden = true;

    let variants: Variant[];
    let products: Product[];
    try {
      [variants, products] = await Promise.all([listVariants(businessId), listProducts(businessId)]);
    } catch (error) {
      root.append(renderHeader(() => void openForm(null)), errorBox);
      errorBox.textContent = formatError(error);
      errorBox.hidden = false;
      return;
    }

    const productName = new Map(products.map((product) => [product.id, product.name]));
    const body =
      variants.length === 0
        ? h('p', { class: 'empty' }, 'No hay variantes todavía.')
        : createTable(
            ['Producto', 'Nombre', 'Tamaño', 'Unidad', 'Precio', 'Activa', 'Disponible', 'Acciones'],
            variants.map((variant) => [
              h('td', {}, productName.get(variant.product_id) ?? '—'),
              h('td', {}, variant.name),
              h('td', {}, variant.size ?? '—'),
              h('td', {}, variant.unit),
              h('td', {}, formatPrice(variant.price)),
              h('td', {}, variant.is_active ? 'Sí' : 'No'),
              h('td', {}, variant.is_available ? 'Sí' : 'No'),
              h('td', {}, rowActions(variant)),
            ]),
          );

    root.append(renderHeader(() => void openForm(null)), errorBox, body);
  }

  async function openForm(variant: Variant | null): Promise<void> {
    let products: Product[] = [];
    try {
      products = await listProducts(businessId);
    } catch {
      products = [];
    }
    const productOptions: SelectOption[] = products.map((product) => ({
      value: String(product.id),
      label: product.name,
    }));

    const form = buildForm(variant, products, productOptions);
    const dialog = showFormDialog(variant ? 'Editar variante' : 'Nueva variante', form);
    form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormError(form);
      const payload: VariantPayload = {
        business_id: businessId,
        product_id: readNumber(form, 'product_id') || null,
        name: readString(form, 'name'),
        size: readOptionalString(form, 'size'),
        unit: readString(form, 'unit'),
        price: readNumber(form, 'price'),
        is_active: readBoolean(form, 'is_active'),
        is_available: readBoolean(form, 'is_available'),
      };
      try {
        if (variant) {
          const { error } = await supabase
            .from(TABLE)
            .update(payload)
            .eq('id', variant.id)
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

  async function toggle(variant: Variant, field: 'is_active' | 'is_available'): Promise<void> {
    try {
      const { error } = await supabase
        .from(TABLE)
        .update({ [field]: !variant[field] })
        .eq('id', variant.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    }
    await reload();
  }

  async function remove(variant: Variant): Promise<void> {
    if (!confirmDelete(`¿Borrar la variante "${variant.name}"?`)) {
      return;
    }
    try {
      const { error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', variant.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    }
    await reload();
  }

  await reload();
}

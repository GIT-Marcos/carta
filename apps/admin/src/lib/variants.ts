import '@/components/ImageField';
import { formatPrice } from '@pedidos/core';
import { createCrudSection } from './crud';
import { supabase } from './supabase';
import { h, imageField } from './ui';
import {
  labeledField,
  labeledBlock,
  textInput,
  numberInput,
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
import { listProducts } from './products';
import type { AppContext, Product, Variant, VariantUnit } from './types';

const TABLE = 'variants';
const UNITS: VariantUnit[] = ['unidad', 'kg', 'lt'];

interface VariantPayload {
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
    form.append(
      labeledBlock('Imagen', imageField('variant', variant.id, variant.business_id, variant.image_path, variant.name)),
    );
  }
  form.append(formActions());
  return form;
}

export async function mountVariants(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  const productName = new Map<number, string>();

  await createCrudSection<Variant, VariantPayload>({
    title: 'Variantes',
    addLabel: 'Nueva variante',
    editLabel: 'Editar variante',
    emptyLabel: 'No hay variantes todavía.',
    table: TABLE,
    columns: ['Producto', 'Nombre', 'Tamaño', 'Unidad', 'Precio', 'Activa', 'Disponible', 'Acciones'],
    list: async (id) => {
      const [variants, products] = await Promise.all([listVariants(id), listProducts(id)]);
      productName.clear();
      for (const product of products) productName.set(product.id, product.name);
      return variants;
    },
    cells: (variant) => [
      h('td', {}, productName.get(variant.product_id) ?? '—'),
      h('td', {}, variant.name),
      h('td', {}, variant.size ?? '—'),
      h('td', {}, variant.unit),
      h('td', {}, formatPrice(variant.price)),
      h('td', {}, variant.is_active ? 'Sí' : 'No'),
      h('td', {}, variant.is_available ? 'Sí' : 'No'),
    ],
    buildForm: async (variant) => {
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
      return buildForm(variant, products, productOptions);
    },
    readPayload: (form) => ({
      product_id: readNumber(form, 'product_id') || null,
      name: readString(form, 'name'),
      size: readOptionalString(form, 'size'),
      unit: readString(form, 'unit'),
      price: readNumber(form, 'price'),
      is_active: readBoolean(form, 'is_active'),
      is_available: readBoolean(form, 'is_available'),
    }),
    deleteMessage: (variant) => `¿Borrar la variante "${variant.name}"?`,
  })(root, ctx);
}

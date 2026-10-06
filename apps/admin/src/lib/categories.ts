import { createCrudSection } from './crud';
import { supabase } from './supabase';
import { h } from './ui';
import {
  labeledField,
  textInput,
  numberInput,
  textareaInput,
  checkboxField,
  formActions,
  formErrorMessage,
  readString,
  readOptionalString,
  readNumber,
  readBoolean,
} from './form';
import type { AppContext, Category } from './types';

const TABLE = 'categories';

interface CategoryPayload {
  name: string;
  description: string | null;
  priority: number;
  is_active: boolean;
  is_available: boolean;
}

export async function listCategories(businessId: number): Promise<Category[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('id, business_id, name, description, priority, is_active, is_available')
    .eq('business_id', businessId)
    .order('priority')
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
    labeledField('Prioridad', numberInput('priority', category?.priority ?? 0, 0, '1')),
    checkboxField('is_active', 'Activa', category?.is_active ?? true),
    checkboxField('is_available', 'Disponible', category?.is_available ?? true),
    formActions(),
  );
  return form;
}

export async function mountCategories(root: HTMLElement, ctx: AppContext): Promise<void> {
  await createCrudSection<Category, CategoryPayload>({
    title: 'Categorías',
    addLabel: 'Nueva categoría',
    editLabel: 'Editar categoría',
    emptyLabel: 'No hay categorías todavía.',
    table: TABLE,
    columns: ['Nombre', 'Prioridad', 'Activa', 'Disponible', 'Acciones'],
    list: (id) => listCategories(id),
    cells: (category) => [
      h('td', {}, category.name),
      h('td', {}, String(category.priority)),
      h('td', {}, category.is_active ? 'Sí' : 'No'),
      h('td', {}, category.is_available ? 'Sí' : 'No'),
    ],
    buildForm: (category) => buildForm(category),
    readPayload: (form) => ({
      name: readString(form, 'name'),
      description: readOptionalString(form, 'description'),
      priority: readNumber(form, 'priority') || 0,
      is_active: readBoolean(form, 'is_active'),
      is_available: readBoolean(form, 'is_available'),
    }),
    deleteMessage: (category) =>
      `¿Borrar la categoría "${category.name}"? Los productos quedarán sin categoría.`,
  })(root, ctx);
}

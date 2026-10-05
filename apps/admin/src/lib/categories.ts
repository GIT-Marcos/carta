import { supabase } from './supabase';
import { formatError } from './errors';
import { h, clear, confirmDelete, createTable, showFormDialog } from './ui';
import {
  labeledField,
  textInput,
  numberInput,
  textareaInput,
  checkboxField,
  formActions,
  formErrorMessage,
  showFormError,
  clearFormError,
  readString,
  readOptionalString,
  readNumber,
  readBoolean,
} from './form';
import type { AppContext, Category } from './types';

const TABLE = 'categories';

interface CategoryPayload {
  business_id: number;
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
  const businessId = ctx.business.id;

  function linkButton(label: string, onClick: () => void, extra = ''): HTMLButtonElement {
    const button = h('button', { class: `btn btn--link ${extra}`, type: 'button' }, label);
    button.addEventListener('click', onClick);
    return button;
  }

  function renderHeader(onAdd: () => void): HTMLElement {
    const header = h('div', { class: 'section__header' });
    const addButton = h('button', { class: 'btn btn--primary', type: 'button' }, 'Nueva categoría');
    addButton.addEventListener('click', onAdd);
    header.append(h('h2', { class: 'section__title' }, 'Categorías'), addButton);
    return header;
  }

  function rowActions(category: Category): HTMLElement {
    const wrap = h('div', { class: 'table__actions' });
    wrap.append(
      linkButton('Editar', () => openForm(category)),
      linkButton(category.is_active ? 'Desactivar' : 'Activar', () => void toggle(category, 'is_active')),
      linkButton(
        category.is_available ? 'No disponible' : 'Disponible',
        () => void toggle(category, 'is_available'),
      ),
      linkButton('Borrar', () => void remove(category), 'btn--danger'),
    );
    return wrap;
  }

  async function reload(): Promise<void> {
    clear(root);
    const errorBox = h('p', { class: 'form__error', role: 'alert' });
    errorBox.hidden = true;

    let categories: Category[];
    try {
      categories = await listCategories(businessId);
    } catch (error) {
      root.append(renderHeader(() => openForm(null)), errorBox);
      errorBox.textContent = formatError(error);
      errorBox.hidden = false;
      return;
    }

    const body =
      categories.length === 0
        ? h('p', { class: 'empty' }, 'No hay categorías todavía.')
        : createTable(
            ['Nombre', 'Prioridad', 'Activa', 'Disponible', 'Acciones'],
            categories.map((category) => [
              h('td', {}, category.name),
              h('td', {}, String(category.priority)),
              h('td', {}, category.is_active ? 'Sí' : 'No'),
              h('td', {}, category.is_available ? 'Sí' : 'No'),
              h('td', {}, rowActions(category)),
            ]),
          );

    root.append(renderHeader(() => openForm(null)), errorBox, body);
  }

  function openForm(category: Category | null): void {
    const form = buildForm(category);
    const dialog = showFormDialog(category ? 'Editar categoría' : 'Nueva categoría', form);
    form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormError(form);
      const payload: CategoryPayload = {
        business_id: businessId,
        name: readString(form, 'name'),
        description: readOptionalString(form, 'description'),
        priority: readNumber(form, 'priority') || 0,
        is_active: readBoolean(form, 'is_active'),
        is_available: readBoolean(form, 'is_available'),
      };
      try {
        if (category) {
          const { error } = await supabase
            .from(TABLE)
            .update(payload)
            .eq('id', category.id)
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

  async function toggle(category: Category, field: 'is_active' | 'is_available'): Promise<void> {
    try {
      const { error } = await supabase
        .from(TABLE)
        .update({ [field]: !category[field] })
        .eq('id', category.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    }
    await reload();
  }

  async function remove(category: Category): Promise<void> {
    if (!confirmDelete(`¿Borrar la categoría "${category.name}"? Los productos quedarán sin categoría.`)) {
      return;
    }
    try {
      const { error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', category.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    }
    await reload();
  }

  await reload();
}

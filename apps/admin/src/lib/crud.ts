import { supabase } from './supabase';
import { formatError } from './errors';
import type { AppErrorContext } from './errors';
import { clearFormError, showFormError } from './form';
import { h, clear, confirmDelete, createTable, showFormDialog } from './ui';
import type { AppContext } from './types';

export interface CrudEntity {
  id: number;
  is_active: boolean;
  is_available: boolean;
}

export interface CrudSaveArgs<TEntity extends CrudEntity, TPayload> {
  form: HTMLFormElement;
  entity: TEntity | null;
  businessId: number;
  payload: TPayload & { business_id: number };
}

export interface CrudConfig<TEntity extends CrudEntity, TPayload> {
  title: string;
  addLabel: string;
  editLabel: string;
  emptyLabel: string;
  table: string;
  columns: string[];
  list(businessId: number): Promise<TEntity[]>;
  cells(
    entity: TEntity,
    helpers: { rows: TEntity[]; reload: () => Promise<void> },
  ): HTMLElement[];
  buildForm(
    entity: TEntity | null,
    businessId: number,
  ): HTMLFormElement | Promise<HTMLFormElement>;
  readPayload(form: HTMLFormElement): TPayload;
  deleteMessage(entity: TEntity): string;
  save?(args: CrudSaveArgs<TEntity, TPayload>): Promise<boolean | void>;
  errorContext?: AppErrorContext;
  afterDelete?(entity: TEntity, businessId: number): Promise<void>;
}

export function createCrudSection<TEntity extends CrudEntity, TPayload>(
  config: CrudConfig<TEntity, TPayload>,
): (root: HTMLElement, ctx: AppContext) => Promise<void> {
  return async (root, ctx) => {
    const businessId = ctx.business.id;

    function linkButton(label: string, onClick: () => void, extra = ''): HTMLButtonElement {
      const button = h('button', { class: `btn btn--link ${extra}`, type: 'button' }, label);
      button.addEventListener('click', onClick);
      return button;
    }

    function renderHeader(): HTMLElement {
      const header = h('div', { class: 'section__header' });
      const addButton = h('button', { class: 'btn btn--primary', type: 'button' }, config.addLabel);
      addButton.addEventListener('click', () => void openForm(null));
      header.append(h('h2', { class: 'section__title' }, config.title), addButton);
      return header;
    }

    function rowActions(entity: TEntity): HTMLElement {
      const wrap = h('div', { class: 'table__actions' });
      wrap.append(
        linkButton('Editar', () => void openForm(entity)),
        linkButton(entity.is_active ? 'Desactivar' : 'Activar', () =>
          void toggle(entity, 'is_active'),
        ),
        linkButton(entity.is_available ? 'No disponible' : 'Disponible', () =>
          void toggle(entity, 'is_available'),
        ),
        linkButton('Borrar', () => void remove(entity), 'btn--danger'),
      );
      return wrap;
    }

    async function reload(): Promise<void> {
      clear(root);
      const errorBox = h('p', { class: 'form__error', role: 'alert' });
      errorBox.hidden = true;

      let rows: TEntity[];
      try {
        rows = await config.list(businessId);
      } catch (error) {
        console.error('[admin:crud-list]', error);
        root.append(renderHeader(), errorBox);
        errorBox.textContent = formatError(error);
        errorBox.hidden = false;
        return;
      }

      const body =
        rows.length === 0
          ? h('p', { class: 'empty' }, config.emptyLabel)
          : h(
              'div',
              {
                class: 'table-wrap',
                role: 'region',
                'aria-label': config.title,
                tabindex: '0',
              },
              createTable(
                config.columns,
                rows.map((row) => [
                  ...config.cells(row, { rows, reload }),
                  h('td', {}, rowActions(row)),
                ]),
              ),
            );

      root.append(renderHeader(), errorBox, body);
    }

    async function openForm(entity: TEntity | null): Promise<void> {
      let form: HTMLFormElement;
      try {
        form = await config.buildForm(entity, businessId);
      } catch (error) {
        console.error('[admin:crud-form]', error);
        window.alert(formatError(error));
        return;
      }
      const dialog = showFormDialog(entity ? config.editLabel : config.addLabel, form);
      form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearFormError(form);
        const payload = { business_id: businessId, ...config.readPayload(form) };
        try {
          if (config.save) {
            const handled = await config.save({ form, entity, businessId, payload });
            if (handled === false) return;
          } else if (entity) {
            const { error } = await supabase
              .from(config.table)
              .update(payload)
              .eq('id', entity.id)
              .eq('business_id', businessId);
            if (error) throw error;
          } else {
            const { error } = await supabase.from(config.table).insert(payload);
            if (error) throw error;
          }
          dialog.close();
          await reload();
        } catch (error) {
          console.error('[admin:crud-save]', error);
          showFormError(form, formatError(error, config.errorContext));
        }
      });
    }

    async function toggle(entity: TEntity, field: 'is_active' | 'is_available'): Promise<void> {
      try {
        const { error } = await supabase
          .from(config.table)
          .update({ [field]: !entity[field] })
          .eq('id', entity.id)
          .eq('business_id', businessId);
        if (error) throw error;
      } catch (error) {
        console.error('[admin:crud-toggle]', error);
        window.alert(formatError(error, config.errorContext));
      }
      await reload();
    }

    async function remove(entity: TEntity): Promise<void> {
      if (!confirmDelete(config.deleteMessage(entity))) {
        return;
      }
      try {
        const { error } = await supabase
          .from(config.table)
          .delete()
          .eq('id', entity.id)
          .eq('business_id', businessId);
        if (error) throw error;
      } catch (error) {
        console.error('[admin:crud-delete]', error);
        window.alert(formatError(error));
        await reload();
        return;
      }
      if (config.afterDelete) {
        try {
          await config.afterDelete(entity, businessId);
        } catch (error) {
          console.error('[admin:crud-reorder]', error);
          window.alert(
            `El borrado se completó, pero falló el reordenamiento: ${formatError(error)}`,
          );
        }
      }
      await reload();
    }

    await reload();
  };
}

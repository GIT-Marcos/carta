import { supabase } from './supabase';
import { formatError } from './errors';
import type { AppErrorContext } from './errors';
import { bindActiveAvailability, clearFormError, readFormSnapshot, showFormError } from './form';
import { emptyState, tableActions } from './table-cells';
import type { TableActionItem } from './table-cells';
import { h, clear, confirmDelete, createTable, message, showMessage, showFormDialog } from './ui';
import type { TableCell, TableColumn } from './ui';
import type { AppContext } from './types';
import { createIcon, alert, check, plus, trash, x } from '@carta/ui/icons';
import type { IconSource } from '@carta/ui/icons';

export interface CrudEntity {
  id: number;
  name: string;
  is_active: boolean;
  is_available: boolean;
}

export interface TableRowFocus {
  id: number;
  dir?: 'up' | 'down';
}

export interface CrudHelpers<TEntity> {
  rows: TEntity[];
  reload: () => Promise<void>;
  /** Re-renderiza solo la tabla con el nuevo orden, sin reconstruct la
      sección (scroll y foco preservados) y re-enfoca la fila movida. */
  applyRows(next: TEntity[], focus?: TableRowFocus): void;
  /** Superficie de error de la sección (errorBox pre-montado): para errores
      fuera de perform() (p.ej. reorder desde la fila). */
  showError(message: string): void;
}

export interface CrudSaveArgs<TEntity extends CrudEntity, TPayload> {
  form: HTMLFormElement;
  entity: TEntity | null;
  businessId: number;
  payload: TPayload & { business_id: number };
}

export interface CrudConfig<TEntity extends CrudEntity, TPayload> {
  title: string;
  /** Ícono de la sección para el header canónico (wayfinding, criterio 2). */
  icon?: IconSource;
  addLabel: string;
  editLabel: string;
  emptyLabel: string;
  entityLabel: string;
  entityPlural: string;
  /** Artículo de los aria-labels de fila ('la categoría'): los labels
      llevan artículo completo; el conteo usa entityLabel solo. */
  entityArticle: string;
  table: string;
  columns: TableColumn[];
  list(businessId: number): Promise<TEntity[]>;
  cells(entity: TEntity, helpers: CrudHelpers<TEntity>): TableCell[];
  buildForm(
    entity: TEntity | null,
    businessId: number,
  ): HTMLFormElement | Promise<HTMLFormElement>;
  readPayload(form: HTMLFormElement): TPayload;
  deleteMessage(entity: TEntity): string;
  canActivate?(entity: TEntity): string | null;
  /** Confirm opcional antes de desactivar (ocultar): puede consultar datos
      (categorías) y devolver el mensaje de forma asíncrona. null/undefined →
      sin confirm. */
  confirmDeactivate?(entity: TEntity): string | null | Promise<string | null>;
  /** Confirm opcional antes de setAvailability (patrón de confirmDeactivate):
      null/undefined → sin confirm. Implementar solo donde el cambio tiene
      impacto derivado (categorías); devolver null al volver a mostrar. */
  confirmAvailability?(entity: TEntity, available: boolean): string | null;
  save?(args: CrudSaveArgs<TEntity, TPayload>): Promise<boolean | void>;
  errorContext?: AppErrorContext;
  afterDelete?(entity: TEntity, businessId: number): Promise<void>;
}

export function createCrudSection<TEntity extends CrudEntity, TPayload>(
  config: CrudConfig<TEntity, TPayload>,
): (root: HTMLElement, ctx: AppContext) => Promise<void> {
  return async (root, ctx) => {
    const businessId = ctx.business.id;
    let errorBox: HTMLDivElement | null = null;
    let busy = false;

    function showError(message: string): void {
      if (!errorBox) return;
      showMessage(errorBox, message);
    }

    async function perform(action: () => Promise<void>): Promise<void> {
      if (busy) return;
      busy = true;
      if (errorBox) {
        errorBox.hidden = true;
      }
      const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
      const disabledStates = buttons.map((button) => [button, button.disabled] as const);
      for (const button of buttons) button.disabled = true;
      try {
        await action();
      } catch (error) {
        console.error('[admin:crud-action]', error);
        showError(formatError(error, config.errorContext));
        for (const [button, disabled] of disabledStates) button.disabled = disabled;
        busy = false;
        return;
      }
      busy = false;
      await reload();
    }

    function renderHeader(): HTMLElement {
      const header = h('div', { class: 'section__header' });
      const addButton = h(
        'button',
        { class: 'btn btn--primary', type: 'button' },
        createIcon(plus),
        h('span', {}, config.addLabel),
      );
      addButton.addEventListener('click', () => void openForm(null));
      const titleGroup = h(
        'div',
        { class: 'section__title-group' },
        ...(config.icon ? [createIcon(config.icon)] : []),
        h('h2', { class: 'section__title' }, config.title),
      );
      header.append(titleGroup, addButton);
      return header;
    }

    function rowActions(entity: TEntity): HTMLElement {
      const entityName = `${config.entityArticle} ${config.entityLabel} ${entity.name}`;
      const items: TableActionItem[] = [];

      if (entity.is_active) {
        items.push(
          {
            label: 'Ocultar',
            ariaLabel: `Ocultar ${entityName}`,
            icon: x,
            onSelect: () => void deactivate(entity),
          },
          {
            label: entity.is_available ? 'Marcar no disponible' : 'Marcar disponible',
            ariaLabel: entity.is_available
              ? `Marcar no disponible ${entityName}`
              : `Marcar disponible ${entityName}`,
            icon: entity.is_available ? alert : check,
            onSelect: () => void setAvailability(entity, !entity.is_available),
          },
        );
      } else if (config.canActivate?.(entity) == null) {
        items.push({
          label: 'Mostrar',
          ariaLabel: `Mostrar ${entityName}`,
          icon: check,
          onSelect: () => void activate(entity),
        });
      }

      items.push({
        label: 'Borrar',
        ariaLabel: `Borrar ${entityName}`,
        icon: trash,
        danger: true,
        onSelect: () => void remove(entity),
      });

      return tableActions({
        entityName,
        onEdit: () => void openForm(entity),
        items,
      });
    }

    async function deactivate(entity: TEntity): Promise<void> {
      let message: string | null = null;
      try {
        message = (await config.confirmDeactivate?.(entity)) ?? null;
      } catch (error) {
        console.error('[admin:crud-deactivate]', error);
        showError(formatError(error));
        return;
      }
      if (message && !window.confirm(message)) return;
      await perform(async () => {
        const { error } = await supabase
          .from(config.table)
          .update({ is_active: false, is_available: false })
          .eq('id', entity.id)
          .eq('business_id', businessId);
        if (error) throw error;
      });
    }

    async function activate(entity: TEntity): Promise<void> {
      const blocked = config.canActivate?.(entity) ?? null;
      if (blocked) {
        showError(blocked);
        return;
      }
      await perform(async () => {
        const { error } = await supabase
          .from(config.table)
          .update({ is_active: true, is_available: false })
          .eq('id', entity.id)
          .eq('business_id', businessId);
        if (error) throw error;
      });
    }

    async function setAvailability(entity: TEntity, available: boolean): Promise<void> {
      if (!entity.is_active) return;
      const message = config.confirmAvailability?.(entity, available) ?? null;
      if (message && !window.confirm(message)) return;
      await perform(async () => {
        const { error } = await supabase
          .from(config.table)
          .update({ is_available: available })
          .eq('id', entity.id)
          .eq('business_id', businessId);
        if (error) throw error;
      });
    }

    let rows: TEntity[] = [];
    let listZone: HTMLElement | null = null;

    function buildCount(): HTMLElement {
      return h(
        'p',
        { class: 'toolbar__count', role: 'status' },
        `${rows.length} ${rows.length === 1 ? config.entityLabel : config.entityPlural}`,
      );
    }

    function buildRows(): HTMLElement {
      return rows.length === 0
        ? emptyState(config.title, config.emptyLabel, config.addLabel, () => void openForm(null))
        : h(
            'div',
            {
              class: 'table-wrap',
            },
            createTable({
              caption: config.title,
              columns: config.columns,
              rows: rows.map((row) => [
                ...config.cells(row, { rows, reload, applyRows, showError }),
                { content: rowActions(row) },
              ]),
              rowHeader: true,
            }),
          );
    }

    function restoreRowFocus(focus: TableRowFocus): void {
      if (!listZone) return;
      const row = listZone.querySelector<HTMLElement>(`tr[data-row-id="${focus.id}"]`);
      if (!row) return;
      const byMove = (dir: string) =>
        row.querySelector<HTMLButtonElement>(`button[data-move="${dir}"]`);
      const target =
        (focus.dir ? byMove(focus.dir) : null) ??
        (focus.dir ? byMove(focus.dir === 'up' ? 'down' : 'up') : null) ??
        row.querySelector<HTMLButtonElement>('button:not([disabled])') ??
        row.querySelector('button');
      target?.focus();
    }

    /** Reposición optimista: pinta el nuevo orden sin reconstruir la sección. */
    function applyRows(next: TEntity[], focus?: TableRowFocus): void {
      rows = next;
      if (listZone) listZone.replaceChildren(buildCount(), buildRows());
      if (focus) restoreRowFocus(focus);
    }

    async function reload(): Promise<void> {
      clear(root);
      errorBox = message('error');
      errorBox.hidden = true;
      listZone = null;

      let nextRows: TEntity[];
      try {
        nextRows = await config.list(businessId);
      } catch (error) {
        console.error('[admin:crud-list]', error);
        root.append(renderHeader(), errorBox);
        showMessage(errorBox, formatError(error));
        return;
      }

      rows = nextRows;
      // La lista vive en la caja primaria (jerarquía de módulos, DESIGN.md §8).
      listZone = h('section', { class: 'card' });
      listZone.append(buildCount(), buildRows());
      root.append(renderHeader(), errorBox, listZone);
    }

    async function openForm(entity: TEntity | null): Promise<void> {
      let form: HTMLFormElement;
      try {
        form = await config.buildForm(entity, businessId);
      } catch (error) {
        console.error('[admin:crud-form]', error);
        showError(formatError(error));
        return;
      }
      bindActiveAvailability(form);
      // Snapshot después de bindActiveAvailability: puede deshabilitar/marcar
      // is_available y eso forma parte del estado inicial (Review Focus 3).
      const savedSnapshot = readFormSnapshot(form);
      const isDirty = (): boolean => readFormSnapshot(form) !== savedSnapshot;
      const dialog = showFormDialog(entity ? config.editLabel : config.addLabel, form, { isDirty });
      dialog.addEventListener('close', () => ctx.setDirty(false));
      form.addEventListener('input', () => {
        if (isDirty()) ctx.setDirty(true);
      });
      form.addEventListener('change', () => {
        if (isDirty()) ctx.setDirty(true);
      });
      form.querySelector('[data-cancel]')?.addEventListener('click', () => {
        if (isDirty() && !window.confirm('¿Descartar los cambios?')) return;
        dialog.close();
      });

      let submitting = false;
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (submitting) return;
        clearFormError(form);
        const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
        submitting = true;
        if (submit) submit.disabled = true;
        const payload = { business_id: businessId, ...config.readPayload(form) };
        try {
          if (config.save) {
            const handled = await config.save({ form, entity, businessId, payload });
            if (handled === false) {
              submitting = false;
              if (submit) submit.disabled = false;
              return;
            }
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
          submitting = false;
          if (submit) submit.disabled = false;
        }
      });
    }

    async function remove(entity: TEntity): Promise<void> {
      if (!confirmDelete(config.deleteMessage(entity))) {
        return;
      }
      let afterDeleteError: string | null = null;
      await perform(async () => {
        const { error } = await supabase
          .from(config.table)
          .delete()
          .eq('id', entity.id)
          .eq('business_id', businessId);
        if (error) throw error;
        if (config.afterDelete) {
          try {
            await config.afterDelete(entity, businessId);
          } catch (error) {
            console.error('[admin:crud-reorder]', error);
            afterDeleteError = `El borrado se completó, pero falló el reordenamiento: ${formatError(error)}`;
          }
        }
      });
      if (afterDeleteError) showError(afterDeleteError);
    }

    await reload();
  };
}

import { formatPrice } from '@carta/core';
import { listCategories } from './categories';
import { duplicateProduct } from './duplicate-product';
import { formatError } from './errors';
import {
  findAllPromotionsFor,
  findPublicPromotionsFor,
  promotionsList,
  promotionsWarning,
} from './promotion-references';
import {
  clearFormError,
  formActions,
  formErrorMessage,
  labeledField,
  readString,
  selectField,
  showFormError,
  textInput,
} from './form';
import {
  consumeCategoryFilter,
  createEmptyFilters,
  filterProducts,
  hasActiveFilters,
  readCategoryFilter,
  type FilterableProduct,
  type ProductFilters,
  type StatusFilter,
} from './product-filters';
import { mountProductEditor } from './product-editor';
import { availabilityBlockerTitle, getProductStatus } from './product-status';
import type { ProductStatus } from './product-status';
import { supabase } from './supabase';
import { emptyState, statusContent, tableActions } from './table-cells';
import type { TableActionItem } from './table-cells';
import { h, clear, confirmDelete, createTable, message, reorderCell, showMessage, showFormDialog } from './ui';
import type { TableCell } from './ui';
import { alert, check, copy, createIcon, packageIcon, plus, trash, x } from '@carta/ui/icons';
import { listPresentations } from './presentations';
import type { AppContext, Category, Product, Presentation } from './types';

const TABLE = 'products';
/** Etiqueta de la columna Orden; se reusa en el footer mobile. */
const ORDER_LABEL = 'Orden';

export async function listProducts(businessId: number): Promise<Product[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select(
      'id, business_id, category_id, name, description, image_path, dietary_tags, allergens, sort_order, is_active, is_available, is_recommended',
    )
    .eq('business_id', businessId)
    .order('sort_order')
    .order('name');
  if (error) throw error;
  return (data ?? []) as Product[];
}

interface ProductRow extends FilterableProduct {
  product: Product;
  status: ProductStatus;
  index: number;
  scopeLength: number;
  activePresentationCount: number;
  minimumPrice: number | null;
  /** Title de bloqueo derivado una vez por fila en loadRows (no re-buscar por render). */
  availabilityBlocker: string | null;
}

interface VisibleNeighbors {
  previous: ProductRow | null;
  next: ProductRow | null;
}

function computeVisibleNeighbors(rows: readonly ProductRow[]): Map<number, VisibleNeighbors> {
  const byCategory = new Map<number | null, ProductRow[]>();
  for (const row of rows) {
    const scope = byCategory.get(row.categoryId) ?? [];
    scope.push(row);
    byCategory.set(row.categoryId, scope);
  }

  const neighbors = new Map<number, VisibleNeighbors>();
  for (const scope of byCategory.values()) {
    scope.forEach((row, index) => {
      neighbors.set(row.product.id, {
        previous: scope[index - 1] ?? null,
        next: scope[index + 1] ?? null,
      });
    });
  }
  return neighbors;
}

function readStatusFilter(value: string): StatusFilter {
  return value === 'published' || value === 'draft' || value === 'unavailable' || value === 'hidden'
    ? value
    : 'all';
}

export async function mountProducts(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  let reordering = false;
  let focusTitle = false;
  let listErrorBox: HTMLDivElement | null = null;
  let listNoticeBox: HTMLDivElement | null = null;
  let filters: ProductFilters = createEmptyFilters();
  // Link cruzado desde Categorías: siembra el filtro de categoría del conteo.
  const seededCategory = consumeCategoryFilter();
  if (seededCategory != null) filters = { ...filters, category: seededCategory };
  let rows: ProductRow[] = [];
  let tableWrap: HTMLDivElement | null = null;
  let categories: Category[] = [];
  let searchInput: HTMLInputElement | null = null;
  let categorySelect: HTMLSelectElement | null = null;
  let statusSelect: HTMLSelectElement | null = null;
  let clearButton: HTMLButtonElement | null = null;
  let countEl: HTMLParagraphElement | null = null;
  let reorderHint: HTMLParagraphElement | null = null;
  let emptyMatches: HTMLParagraphElement | null = null;
  let resetFiltersOnBack = false;

  async function moveProduct(
    product: Product,
    newIndex: number,
    reload: () => Promise<void>,
  ): Promise<void> {
    if (reordering) return;
    reordering = true;
    let failure: string | null = null;
    try {
      const { error } = await supabase.rpc('reorder_product', {
        p_product_id: product.id,
        p_target_index: newIndex,
      });
      if (error) throw error;
    } catch (error) {
      console.error('[admin:products-reorder]', error);
      failure = formatError(error, 'product-reorder');
    } finally {
      reordering = false;
      await reload();
    }
    if (failure && listErrorBox) showMessage(listErrorBox, failure);
  }

  async function removeProduct(product: Product): Promise<void> {
    let promotionNames: string[];
    try {
      promotionNames = await findAllPromotionsFor(businessId, {
        kind: 'product',
        id: product.id,
      });
    } catch (error) {
      console.error('[admin:product-delete-check]', error);
      promotionNames = [];
    }

    if (promotionNames.length > 0) {
      if (listErrorBox) {
        const which = promotionNames.length === 1 ? 'la promoción' : 'las promociones';
        const them = promotionNames.length === 1 ? 'esa promoción' : 'esas promociones';
        showMessage(
          listErrorBox,
          `No se puede borrar "${product.name}": sus presentaciones están en ${which} ${promotionsList(promotionNames)}. Quitá sus presentaciones de ${them} para poder borrarlo.`,
        );
      }
      return;
    }

    if (
      !confirmDelete(
        `¿Borrar el producto "${product.name}"? Se borrarán sus presentaciones y no se puede deshacer.`,
      )
    ) {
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
      console.error('[admin:product-delete]', error);
      if (listErrorBox) {
        showMessage(listErrorBox, formatError(error, 'product-delete'));
      }
      return;
    }

    let normalizeError: string | null = null;
    try {
      const { error } = await supabase.rpc('normalize_product_order', {
        p_business_id: businessId,
        p_category_id: product.category_id,
      });
      if (error) throw error;
    } catch (error) {
      console.error('[admin:products-normalize]', error);
      normalizeError = `El producto se borró, pero falló el reordenamiento: ${formatError(error)}`;
    }

    await renderList();
    if (normalizeError && listErrorBox) showMessage(listErrorBox, normalizeError);
  }

  /** Ocultar desde el menú de fila: misma semántica y mensaje que el
      toggle del editor (is_active + is_available en falso). Mostrar queda
      en el editor: ahí viven los guardas (presentación activa y mínimos de
      opciones) que evitan mostrar un producto que el sitio no puede vender. */
  async function deactivateProduct(product: Product): Promise<void> {
    let promotionNames: string[];
    try {
      promotionNames = await findPublicPromotionsFor(businessId, {
        kind: 'product',
        id: product.id,
      });
    } catch (error) {
      console.error('[admin:product-deactivate-check]', error);
      if (listErrorBox) showMessage(listErrorBox, formatError(error));
      return;
    }
    const warning = promotionsWarning(promotionNames);
    if (
      !confirmDelete(
        `¿Ocultar "${product.name}"? Dejará de verse en el sitio. Las presentaciones, opciones e imagen se conservan.${warning ? ` ${warning}` : ''}`,
      )
    ) {
      return;
    }

    try {
      const { error } = await supabase
        .from(TABLE)
        .update({ is_active: false, is_available: false })
        .eq('id', product.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      console.error('[admin:product-save]', error);
      if (listErrorBox) {
        showMessage(listErrorBox, formatError(error, 'product-save'));
      }
      return;
    }

    await renderList();
  }

  /** Disponibilidad desde el menú de fila: el mismo toggle reversible que
      categorías/promociones (crud). Sin confirmación: es reversible, y el
      producto sigue visible con el aviso (semántica del editor). */
  async function setProductAvailability(product: Product, available: boolean): Promise<void> {
    if (!product.is_active) return;

    try {
      const { error } = await supabase
        .from(TABLE)
        .update({ is_available: available })
        .eq('id', product.id)
        .eq('business_id', businessId);
      if (error) throw error;
    } catch (error) {
      console.error('[admin:product-save]', error);
      if (listErrorBox) {
        showMessage(listErrorBox, formatError(error, 'product-save'));
      }
      return;
    }

    await renderList();
  }

  function openEditor(product: Product | null): void {
    void mountProductEditor(root, ctx, product, onBack, () => {
      resetFiltersOnBack = true;
    });
  }

  function openDuplicateDialog(source: Product): void {
    const form = h('form', {});
    form.append(
      formErrorMessage(),
      labeledField('Nombre del nuevo producto', textInput('name', `${source.name} (copia)`)),
      formActions('Duplicar'),
    );
    const dialog = showFormDialog('Duplicar producto', form);
    form.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormError(form);

      const name = readString(form, 'name');
      if (!name) {
        showFormError(form, 'El nombre es obligatorio.');
        return;
      }

      const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submit) submit.disabled = true;

      try {
        const result = await duplicateProduct(source, name, businessId);
        dialog.close();
        const presentaciones = result.failedPresentations > 0
          ? `${result.copiedPresentations} de ${result.copiedPresentations + result.failedPresentations} presentaciones (fallaron ${result.failedPresentations}); revisá las que faltan`
          : `${result.copiedPresentations} ${result.copiedPresentations === 1 ? 'presentación' : 'presentaciones'} copiadas`;
        let grupos = '';
        if (result.sourceGroups > 0) {
          if (result.groupsFailed) grupos = 'falló la copia de grupos; las opciones no se copiaron';
          else if (result.optionsFailed)
            grupos = `se copiaron ${result.copiedGroups} ${result.copiedGroups === 1 ? 'grupo' : 'grupos'}, pero falló la copia de opciones`;
          else
            grupos = `se copiaron ${result.copiedGroups} ${result.copiedGroups === 1 ? 'grupo' : 'grupos'} y ${result.copiedOptions} ${result.copiedOptions === 1 ? 'opción' : 'opciones'}`;
        }
        resetFilters();
        await renderList();
        if (listNoticeBox) {
          showMessage(
            listNoticeBox,
            `Se creó el borrador "${result.product.name}": ${presentaciones}${grupos ? ` · ${grupos}` : ''} · La imagen no se copia.`,
          );
        }
      } catch (error) {
        if (submit) submit.disabled = false;
        console.error('[admin:product-duplicate]', error);
        showFormError(form, formatError(error, 'product-save'));
      }
    });
  }

  const onBack = (): void => {
    if (resetFiltersOnBack) {
      filters = createEmptyFilters();
      resetFiltersOnBack = false;
    }
    focusTitle = true;
    void renderList();
  };

  async function loadRows(): Promise<{ rows: ProductRow[]; categories: Category[] }> {
    let products: Product[];
    let categories: Category[];
    let presentations: Presentation[];
    [products, categories, presentations] = await Promise.all([
      listProducts(businessId),
      listCategories(businessId),
      listPresentations(businessId),
    ]);

    const presentationsByProduct = new Map<number, Presentation[]>();
    for (const presentation of presentations) {
      const list = presentationsByProduct.get(presentation.product_id) ?? [];
      list.push(presentation);
      presentationsByProduct.set(presentation.product_id, list);
    }

    const categoryById = new Map<number, Category>();
    const categoryRank = new Map<number, number>();
    categories.forEach((category, index) => {
      categoryById.set(category.id, category);
      categoryRank.set(category.id, index);
    });

    const rankOf = (categoryId: number | null): number =>
      categoryId == null ? categories.length : (categoryRank.get(categoryId) ?? categories.length);

    const sorted = [...products].sort((a, b) => {
      const byCategory = rankOf(a.category_id) - rankOf(b.category_id);
      if (byCategory !== 0) return byCategory;
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.name.localeCompare(b.name, 'es');
    });

    const scopeByCategory = new Map<number | null, Product[]>();
    const scopeIndexByProduct = new Map<number, number>();
    for (const product of sorted) {
      const scope = scopeByCategory.get(product.category_id) ?? [];
      scopeIndexByProduct.set(product.id, scope.length);
      scope.push(product);
      scopeByCategory.set(product.category_id, scope);
    }

    const rows = sorted.map((product): ProductRow => {
      const productPresentations = presentationsByProduct.get(product.id) ?? [];
      const activePresentations = productPresentations.filter(
        (presentation) => presentation.is_active,
      );
      const minimumPrice =
        activePresentations.length > 0
          ? Math.min(...activePresentations.map((presentation) => Number(presentation.price)))
          : null;
      const category = categoryById.get(product.category_id ?? -1) ?? null;
      const status = getProductStatus(product, productPresentations, category);
      return {
        product,
        name: product.name,
        categoryId: product.category_id,
        categoryName: category?.name ?? null,
        availabilityBlocker: availabilityBlockerTitle(category),
        statusKind: status.kind,
        status,
        index: scopeIndexByProduct.get(product.id) ?? 0,
        scopeLength: scopeByCategory.get(product.category_id)?.length ?? 0,
        activePresentationCount: activePresentations.length,
        minimumPrice,
      };
    });

    return { rows, categories };
  }

  function buildRowCells(
    row: ProductRow,
    neighbors: VisibleNeighbors,
    groupStart: boolean,
  ): TableCell[] {
    const metadata =
      row.minimumPrice == null
        ? 'Sin presentaciones activas'
        : `Desde ${formatPrice(row.minimumPrice)} · ${row.activePresentationCount} ${
            row.activePresentationCount === 1 ? 'presentación' : 'presentaciones'
          }`;
    const nameCell = h(
      'div',
      {},
      h('div', { class: 'table__card-header' }, h('span', { class: 'table__primary' }, row.product.name)),
      h('div', { class: 'table__summary' }, h('span', { class: 'table__meta' }, metadata)),
    );

    const orderCell = h(
      'div',
      { class: 'table__summary' },
      h('span', { class: 'table__meta table__order-label', 'aria-hidden': 'true' }, ORDER_LABEL),
      h('span', { class: 'table__meta' }, `${row.index + 1}/${row.scopeLength}`),
      reorderCell({
        label: row.product.name,
        isFirst: neighbors.previous == null,
        isLast: neighbors.next == null,
        onMove: (delta) => {
          const target = delta === -1 ? neighbors.previous : neighbors.next;
          if (target) void moveProduct(row.product, target.index, renderList);
        },
      }),
    );

    const items: TableActionItem[] = [
      {
        label: 'Duplicar',
        ariaLabel: `Duplicar producto ${row.product.name}`,
        icon: copy,
        onSelect: () => openDuplicateDialog(row.product),
      },
    ];
    if (row.product.is_active) {
      // Solo filas activas: mostrar exige los guardas del editor
      // (presentación activa y mínimos de opciones).
      items.push({
        label: 'Ocultar',
        ariaLabel: `Ocultar producto ${row.product.name}`,
        icon: x,
        onSelect: () => void deactivateProduct(row.product),
      });
      // Un Borrador (activo sin presentaciones) no vende aunque esté
      // disponible: el toggle solo aparece cuando puede cambiar el estado.
      if (row.activePresentationCount > 0) {
        // "Marcar disponible" no tiene efecto si la categoría neutraliza: disabled
        // con el porqué (el title nombra la categoría). "Marcar no disponible"
        // siempre tiene efecto: sigue habilitado. La razón visible vive en el badge
        // de la fila (statusContent).
        const markingAvailable = !row.product.is_available;
        items.push({
          label: row.product.is_available ? 'Marcar no disponible' : 'Marcar disponible',
          ariaLabel: row.product.is_available
            ? `Marcar no disponible el producto ${row.product.name}`
            : `Marcar disponible el producto ${row.product.name}`,
          icon: row.product.is_available ? alert : check,
          disabled: markingAvailable && row.availabilityBlocker != null,
          title: markingAvailable ? (row.availabilityBlocker ?? undefined) : undefined,
          onSelect: () => void setProductAvailability(row.product, !row.product.is_available),
        });
      }
    }
    items.push({
      label: 'Borrar',
      ariaLabel: `Borrar producto ${row.product.name}`,
      icon: trash,
      danger: true,
      onSelect: () => void removeProduct(row.product),
    });
    const actions = tableActions({
      entityName: `producto ${row.product.name}`,
      onEdit: () => openEditor(row.product),
      items,
    });

    return [
      {
        content: nameCell,
        rowClass: groupStart ? 'table__row--group-start' : undefined,
      },
      {
        content: h(
          'div',
          { class: 'table__summary' },
          h('span', {}, row.categoryName ?? 'Sin categoría'),
        ),
      },
      { content: orderCell },
      { content: statusContent(row.status) },
      { content: actions },
    ];
  }

  function resetFilters(): void {
    filters = createEmptyFilters();
    if (searchInput) searchInput.value = '';
    if (categorySelect) categorySelect.value = 'all';
    if (statusSelect) statusSelect.value = 'all';
    renderRows();
  }

  function renderRows(): void {
    if (!tableWrap || !countEl || !clearButton || !reorderHint || !emptyMatches) return;

    const visible = filterProducts(rows, filters);
    const filtersActive = hasActiveFilters(filters);

    countEl.textContent = `${visible.length} ${visible.length === 1 ? 'producto' : 'productos'}`;
    clearButton.hidden = !filtersActive;
    reorderHint.hidden = !filtersActive;
    emptyMatches.hidden = visible.length > 0;
    tableWrap.hidden = visible.length === 0;

    if (visible.length === 0) {
      tableWrap.replaceChildren();
      return;
    }

    const neighborsByProduct = computeVisibleNeighbors(visible);

    tableWrap.replaceChildren(
      createTable({
        caption: 'Productos',
        columns: [
          { label: 'Nombre', className: 'table__cell--name' },
          { label: 'Categoría', className: 'table__cell--summary' },
          { label: ORDER_LABEL, className: 'table__cell--summary table__cell--order' },
          {
            label: 'Estado',
            className: 'table__cell--status',
            hint: {
              label: 'Qué significa el estado del producto',
              lines: [
                'Disponible: visible y a la venta.',
                'No disponible: visible con aviso, sin venta.',
                'Oculto: no aparece en el sitio.',
                'Borrador: activo sin presentaciones — agregá presentaciones para venderlo.',
                'Se vende solo si la categoría, el producto y al menos una presentación están disponibles.',
                'El motivo exacto se lista bajo el estado en cada fila.',
              ],
            },
          },
          { label: 'Acciones', className: 'table__cell--actions' },
        ],
        rows: visible.map((row, index) => {
          const neighbors = neighborsByProduct.get(row.product.id) ?? {
            previous: null,
            next: null,
          };
          // Límite de bloque de categoría: la fila visible anterior es de otra
          // categoría. La primera fila no lleva divisor (el thead ya separa).
          const groupStart = index > 0 && visible[index - 1].categoryId !== row.categoryId;
          return buildRowCells(row, neighbors, groupStart);
        }),
        rowHeader: true,
      }),
    );
  }

  async function renderList(): Promise<void> {
    clear(root);
    tableWrap = null;
    searchInput = null;
    categorySelect = null;
    statusSelect = null;
    clearButton = null;
    countEl = null;
    reorderHint = null;
    emptyMatches = null;

    const title = h('h2', { class: 'section__title', tabindex: '-1' }, 'Productos');
    const titleGroup = h('div', { class: 'section__title-group' }, createIcon(packageIcon), title);
    const addButton = h(
      'button',
      { class: 'btn btn--primary', type: 'button' },
      createIcon(plus),
      h('span', {}, 'Nuevo producto'),
    );
    addButton.addEventListener('click', () => {
      openEditor(null);
    });
    const header = h('div', { class: 'section__header' }, titleGroup, addButton);

    const errorBox = message('error');
    errorBox.hidden = true;
    listErrorBox = errorBox;
    const noticeBox = message('success');
    noticeBox.hidden = true;
    listNoticeBox = noticeBox;

    root.append(header, errorBox, noticeBox);

    let data: { rows: ProductRow[]; categories: Category[] };
    try {
      data = await loadRows();
    } catch (error) {
      console.error('[admin:products-list]', error);
      showMessage(errorBox, formatError(error));
      return;
    }

    rows = data.rows;
    categories = data.categories;

    if (
      typeof filters.category === 'number' &&
      !categories.some((category) => category.id === filters.category)
    ) {
      filters.category = 'all';
    }

    if (focusTitle) {
      title.focus();
      focusTitle = false;
    }

    if (rows.length === 0) {
      // Catálogo vacío: el empty-state también vive en la caja primaria.
      root.append(
        h(
          'section',
          { class: 'card' },
          emptyState('Productos', 'No hay productos todavía.', 'Nuevo producto', () =>
            openEditor(null),
          ),
        ),
      );
      return;
    }

    const toolbar = h('div', { class: 'toolbar' });

    const search = textInput('product-search');
    search.type = 'search';
    search.placeholder = 'Nombre o categoría';
    search.value = filters.query;
    searchInput = search;
    search.addEventListener('input', () => {
      filters.query = search.value;
      renderRows();
    });

    const category = selectField(
      'category-filter',
      [
        { value: 'all', label: 'Todas las categorías' },
        ...categories.map((entry) => ({ value: String(entry.id), label: entry.name })),
        { value: 'none', label: 'Sin categoría' },
      ],
      filters.category === 'all' || filters.category === 'none'
        ? filters.category
        : String(filters.category),
    );
    categorySelect = category;
    category.addEventListener('change', () => {
      filters.category = readCategoryFilter(category.value);
      renderRows();
    });

    const status = selectField(
      'status-filter',
      [
        { value: 'all', label: 'Todos' },
        { value: 'published', label: 'Disponible' },
        { value: 'draft', label: 'Borrador' },
        { value: 'unavailable', label: 'No disponible' },
        { value: 'hidden', label: 'Oculto' },
      ],
      filters.status,
    );
    statusSelect = status;
    status.addEventListener('change', () => {
      filters.status = readStatusFilter(status.value);
      renderRows();
    });

    const clearFilters = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Limpiar filtros');
    clearButton = clearFilters;
    clearFilters.addEventListener('click', () => {
      resetFilters();
      search.focus();
    });

    const count = h('p', { class: 'toolbar__count', role: 'status' });
    countEl = count;

    const searchField = labeledField('Buscar', search);
    searchField.classList.add('toolbar__field', 'toolbar__field--search');
    const categoryField = labeledField('Categoría', category);
    categoryField.classList.add('toolbar__field');
    const statusField = labeledField('Estado', status);
    statusField.classList.add('toolbar__field');

    toolbar.append(searchField, categoryField, statusField, clearFilters, count);

    const hint = h(
      'p',
      { class: 'hint' },
      'Con filtros, las flechas mueven el producto hasta el visible más cercano de su categoría.',
    );
    reorderHint = hint;

    const empty = h('p', { class: 'empty' });
    emptyMatches = empty;
    const emptyClear = h('button', { class: 'btn btn--link', type: 'button' }, 'Limpiar filtros');
    emptyClear.addEventListener('click', () => {
      resetFilters();
      search.focus();
    });
    empty.append('No hay productos que coincidan. ', emptyClear);

    const table = h('div', { class: 'table-wrap' });
    tableWrap = table;
    // La lista vive en la caja primaria (jerarquía de módulos, DESIGN.md §8);
    // los refs (countEl, emptyMatches, tableWrap, reorderHint) siguen siendo
    // mutados por renderRows() sobre los mismos nodos.
    const list = h('section', { class: 'card' });
    list.append(toolbar, hint, empty, table);
    root.append(list);
    renderRows();
  }

  await renderList();
}

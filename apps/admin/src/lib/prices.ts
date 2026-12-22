import { formatPrice } from '@carta/core';
import { formatError } from './errors';
import { checkboxField, labeledField, numberInput, selectField, textInput } from './form';
import { MAX_PRICE } from './limits';
import { listPresentations } from './presentations';
import { readCategoryFilter, type CategoryFilter } from './product-filters';
import { listProducts } from './products';
import { supabase } from './supabase';
import { statusContent } from './table-cells';
import type { StatusDisplay } from './table-cells';
import { clear, confirmDelete, createTable, h, message, showMessage } from './ui';
import type { TableCell } from './ui';
import type { AppContext, Category, Presentation } from './types';
import { createIcon, wallet } from '@carta/ui/icons';

export type PriceOperationKind = 'set' | 'amount' | 'percent';
export type PriceRounding = 'exact' | '50' | '100';

export interface PriceOperation {
  kind: PriceOperationKind;
  value: number;
  rounding: PriceRounding;
}

export interface PriceRow {
  presentationId: number;
  productId: number;
  productName: string;
  categoryId: number | null;
  categoryName: string | null;
  presentationName: string;
  currentPrice: number;
  isActive: boolean;
  isAvailable: boolean;
}

/** Única fuente de cálculo: alimenta la preview y el payload del RPC (brief §5). */
export function computeNewPrice(currentPrice: number, operation: PriceOperation): number {
  const raw =
    operation.kind === 'set'
      ? operation.value
      : currentPrice +
        (operation.kind === 'amount'
          ? operation.value
          : (currentPrice * operation.value) / 100);
  if (operation.kind !== 'percent' || operation.rounding === 'exact') return Math.ceil(raw);
  const step = operation.rounding === '50' ? 50 : 100;
  return Math.ceil(raw / step) * step;
}

export function isPriceResultValid(newPrice: number): boolean {
  return newPrice >= 0 && newPrice <= MAX_PRICE;
}

export function presentationStatus(row: PriceRow): StatusDisplay {
  if (!row.isActive) return { kind: 'hidden', label: 'Oculto', reasons: [] };
  if (!row.isAvailable) return { kind: 'unavailable', label: 'No disponible', reasons: [] };
  return { kind: 'published', label: 'Disponible', reasons: [] };
}

export async function loadPriceRows(
  businessId: number,
): Promise<{ rows: PriceRow[]; categories: Category[] }> {
  // Categorías con consulta propia y liviana: listCategories computa conteos
  // con 2 consultas extra (products/presentations) que esta vista no usa.
  const [presentations, products, categoriesRes] = await Promise.all([
    listPresentations(businessId),
    listProducts(businessId),
    supabase
      .from('categories')
      .select('id, business_id, name, description, sort_order, is_active, is_available')
      .eq('business_id', businessId)
      .order('sort_order')
      .order('name'),
  ]);
  if (categoriesRes.error) throw categoriesRes.error;
  const categories = (categoriesRes.data ?? []) as Category[];

  const categoryById = new Map<number, Category>();
  for (const category of categories) categoryById.set(category.id, category);

  // Presentaciones por producto conservando su orden (listPresentations: id).
  const presentationsByProduct = new Map<number, Presentation[]>();
  for (const presentation of presentations) {
    const list = presentationsByProduct.get(presentation.product_id) ?? [];
    list.push(presentation);
    presentationsByProduct.set(presentation.product_id, list);
  }

  // Filas en orden de catálogo: por cada producto (sort_order, name), sus
  // presentaciones. Presentaciones huérfanas por carrera de borrado: se
  // saltean (no hay producto al que colgarlas).
  const rows: PriceRow[] = [];
  for (const product of products) {
    const category =
      product.category_id != null ? (categoryById.get(product.category_id) ?? null) : null;
    for (const presentation of presentationsByProduct.get(product.id) ?? []) {
      rows.push({
        presentationId: presentation.id,
        productId: product.id,
        productName: product.name,
        categoryId: product.category_id,
        categoryName: category?.name ?? null,
        presentationName: presentation.name,
        currentPrice: presentation.price,
        isActive: presentation.is_active,
        isAvailable: presentation.is_available,
      });
    }
  }
  return { rows, categories };
}

export async function bulkUpdatePrices(
  businessId: number,
  items: { id: number; price: number }[],
): Promise<void> {
  const { error } = await supabase.rpc('bulk_update_prices', {
    p_business_id: businessId,
    p_items: items,
  });
  if (error) throw error;
}

/** Valor de la operación: texto vacío → null (sin valor, no es error);
    no finito, o no entero salvo en porcentaje → null (inválido). */
function readOperationValue(text: string, kind: PriceOperationKind): number | null {
  if (text === '') return null;
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) return null;
  if (kind !== 'percent' && !Number.isInteger(parsed)) return null;
  return parsed;
}

export async function mountPrices(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  let rows: PriceRow[] = [];
  let categories: Category[] = [];
  const selection = new Set<number>();
  let operationKind: PriceOperationKind = 'set';
  let operationRounding: PriceRounding = '50';
  let categoryFilter: CategoryFilter = 'all';
  let query = '';
  let applying = false;

  let valueInput: HTMLInputElement | null = null;
  let selectAllInput: HTMLInputElement | null = null;
  let countEl: HTMLParagraphElement | null = null;
  let tableWrap: HTMLDivElement | null = null;
  let emptyMatches: HTMLParagraphElement | null = null;

  const errorBox = message('error');
  errorBox.hidden = true;
  const successBox = message('success');
  successBox.hidden = true;
  const applyButton = h(
    'button',
    { class: 'btn btn--primary', type: 'button', disabled: true },
    h('span', {}, 'Aplicar'),
  );

  /** Parseo único del valor de la operación: alimenta la preview, los
      mensajes y el payload de Aplicar (anti-goal "cálculo duplicado").
      Texto no vacío e inválido → null (estado de error); vacío →
      valueReady: false (previews en '—', sin mensaje). */
  function readOperation(): { operation: PriceOperation; valueReady: boolean } | null {
    if (!valueInput) return null;
    const text = valueInput.value.trim();
    const parsed = readOperationValue(text, operationKind);
    if (parsed === null && text !== '') return null;
    return {
      operation: { kind: operationKind, value: parsed ?? 0, rounding: operationRounding },
      valueReady: parsed !== null,
    };
  }

  function visibleRows(): PriceRow[] {
    const needle = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (categoryFilter === 'all' ||
          (categoryFilter === 'none' ? row.categoryId == null : row.categoryId === categoryFilter)) &&
        (needle === '' ||
          row.productName.toLowerCase().includes(needle) ||
          row.presentationName.toLowerCase().includes(needle)),
    );
  }

  /** Reconstruye solo la tabla: los controles del toolbar no se tocan
      (conservan foco); el conteo y el disabled de Aplicar se actualizan
      por referencia en cada render. */
  function renderRows(): void {
    if (!tableWrap || !countEl || !emptyMatches) return;

    // readOperation una vez por render: la misma operación arma la preview,
    // los mensajes, las inválidas y el estado del botón.
    const read = readOperation();
    const visible = visibleRows();

    countEl.textContent = `${selection.size} de ${rows.length} presentaciones seleccionadas`;
    // Re-sync del "Seleccionar todo" (vive en el toolbar, fuera de la tabla).
    if (selectAllInput) {
      selectAllInput.checked =
        visible.length > 0 && visible.every((row) => selection.has(row.presentationId));
    }

    // Seleccionadas cuyo resultado queda fuera de rango: bloquean Aplicar.
    let invalidSelected = 0;
    if (read !== null && read.valueReady) {
      for (const row of visible) {
        if (!selection.has(row.presentationId)) continue;
        if (!isPriceResultValid(computeNewPrice(row.currentPrice, read.operation))) {
          invalidSelected += 1;
        }
      }
    }

    if (read === null) {
      showMessage(
        errorBox,
        'Ingresá un número válido: entero para fijar o monto, con decimales para porcentaje.',
      );
    } else if (read.valueReady && invalidSelected > 0) {
      showMessage(
        errorBox,
        `No se puede aplicar: hay ${invalidSelected} ${
          invalidSelected === 1 ? 'presentación' : 'presentaciones'
        } con precio fuera de rango (0 a $99.999.999). Ajustá la operación o deseleccioná esas filas.`,
      );
    } else {
      // Operación parseada sin inválidas, o input vacío: ningún mensaje activo.
      errorBox.hidden = true;
    }

    applyButton.disabled =
      selection.size === 0 || read === null || !read.valueReady || invalidSelected > 0;

    emptyMatches.hidden = visible.length > 0;
    tableWrap.hidden = visible.length === 0;
    if (visible.length === 0) {
      tableWrap.replaceChildren();
      return;
    }

    const tableRows: TableCell[][] = [];
    let currentProductId: number | null = null;
    for (const row of visible) {
      // Fila de grupo por producto: las presentaciones de un producto son
      // consecutivas en rows y el filtro conserva el orden.
      if (row.productId !== currentProductId) {
        currentProductId = row.productId;
        tableRows.push([
          {
            content: h(
              'div',
              { class: 'table__card-header' },
              h('span', { class: 'table__primary' }, row.productName),
              h('span', { class: 'table__meta' }, row.categoryName ?? '(Sin categoría)'),
            ),
            colspan: 4,
          },
        ]);
      }

      const checkbox = h(
        'input',
        { type: 'checkbox', 'aria-label': `Seleccionar ${row.presentationName}` },
      );
      checkbox.checked = selection.has(row.presentationId);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) selection.add(row.presentationId);
        else selection.delete(row.presentationId);
        renderRows();
        // El re-render reemplaza el nodo enfocado: devolver el foco al
        // checkbox de la misma fila (navegación por teclado).
        tableWrap
          ?.querySelector<HTMLTableRowElement>(`tr[data-row-id="${row.presentationId}"]`)
          ?.querySelector<HTMLInputElement>('input[type="checkbox"]')
          ?.focus();
      });

      const nameCell = h(
        'div',
        {},
        h(
          'div',
          { class: 'table__card-header' },
          h('span', { class: 'table__primary' }, row.presentationName),
        ),
        statusContent(presentationStatus(row)),
      );

      let newPriceContent: Node | string = '—';
      if (read !== null && read.valueReady && selection.has(row.presentationId)) {
        const newPrice = computeNewPrice(row.currentPrice, read.operation);
        // Patrón product-options: signo menos tipográfico (U+2212) si da negativo.
        const text = newPrice < 0 ? `−${formatPrice(Math.abs(newPrice))}` : formatPrice(newPrice);
        newPriceContent = isPriceResultValid(newPrice)
          ? text
          : h(
              'span',
              {
                class: 'table__price--invalid',
                title:
                  'El resultado queda fuera del rango 0 a $99.999.999. Ajustá la operación o deseleccioná la fila.',
              },
              text,
            );
      }

      tableRows.push([
        { content: checkbox, rowId: row.presentationId },
        { content: nameCell },
        { content: formatPrice(row.currentPrice) },
        { content: newPriceContent },
      ]);
    }

    tableWrap.replaceChildren(
      createTable({
        caption: 'Presentaciones por producto',
        columns: [
          { label: 'Seleccionar', align: 'center' },
          { label: 'Presentación' },
          { label: 'Precio actual', align: 'end' },
          { label: 'Nuevo precio', align: 'end' },
        ],
        rows: tableRows,
      }),
    );
  }

  async function applyPrices(): Promise<void> {
    if (applying) return;
    // Misma computación que la preview (readOperation): el payload nunca
    // diverge de lo previsualizado (anti-goal "cálculo duplicado").
    const read = readOperation();
    if (read === null || !read.valueReady) return;
    const items = rows
      .filter((row) => selection.has(row.presentationId))
      .map((row) => ({
        id: row.presentationId,
        price: computeNewPrice(row.currentPrice, read.operation),
      }));
    // Doble guarda (el botón ya está bloqueado): nada fuera de rango viaja al RPC.
    if (items.some((item) => !isPriceResultValid(item.price))) return;
    if (
      !confirmDelete(
        `¿Aplicar los precios previsualizados a ${items.length} ${
          items.length === 1 ? 'presentación' : 'presentaciones'
        }? Esta acción no se puede deshacer.`,
      )
    ) {
      return;
    }
    applying = true;
    applyButton.disabled = true;
    try {
      await bulkUpdatePrices(businessId, items);
    } catch (error) {
      console.error('[admin:prices]', error);
      // El RPC es all-or-nothing: nada cambió y se puede reintentar.
      applyButton.disabled = false;
      showMessage(errorBox, formatError(error, 'prices-bulk'));
      return;
    } finally {
      applying = false;
    }

    // Aplicado: la lista en memoria quedó obsoleta. Limpiar la selección
    // aunque el refresco falle — reintentar con precios viejos duplicaría
    // el ajuste (el modo de falla que descartó la alternativa B del brief).
    selection.clear();
    try {
      rows = (await loadPriceRows(businessId)).rows;
      renderRows();
      showMessage(successBox, 'Precios actualizados.');
    } catch (refreshError) {
      console.error('[admin:prices]', refreshError);
      // Los precios SÍ se aplicaron; solo falló el refresco. Congelar la
      // vista: los controles no pueden re-renderizarla con precios viejos
      // ni re-seleccionar filas obsoletas. Sale del estado recargando.
      if (tableWrap) {
        tableWrap.hidden = true;
        tableWrap.replaceChildren();
      }
      for (const control of [categoryEl, search, operationEl, valueEl, roundingEl]) {
        control.disabled = true;
      }
      if (selectAllInput) selectAllInput.disabled = true;
      if (countEl) {
        countEl.textContent = `0 de ${rows.length} presentaciones seleccionadas`;
      }
      staleNotice.hidden = false;
      showMessage(
        errorBox,
        'Los precios se aplicaron, pero la lista no se pudo recargar. Recargá la página para verlos.',
      );
    }
  }
  applyButton.addEventListener('click', () => void applyPrices());

  clear(root);
  root.append(
    h(
      'div',
      { class: 'section__header' },
      h(
        'div',
        { class: 'section__title-group' },
        createIcon(wallet),
        h('h2', { class: 'section__title' }, 'Precios'),
      ),
      applyButton,
    ),
    errorBox,
    successBox,
  );

  try {
    const loaded = await loadPriceRows(businessId);
    rows = loaded.rows;
    categories = loaded.categories;
  } catch (error) {
    console.error('[admin:prices]', error);
    showMessage(errorBox, formatError(error));
    return;
  }

  if (rows.length === 0) {
    // Catálogo vacío: el empty también vive en la caja primaria.
    root.append(
      h(
        'section',
        { class: 'card' },
        h('p', { class: 'empty' }, 'Todavía no hay presentaciones en el catálogo.'),
      ),
    );
    return;
  }

  const toolbar = h('div', { class: 'toolbar' });

  // Valor: su texto NO va a estado; readOperation() lo lee en cada render.
  const valueEl = numberInput('price-op-value', null);
  valueEl.step = '1';
  valueEl.addEventListener('input', () => {
    renderRows();
  });
  valueInput = valueEl;

  // Redondeo: aplica solo al porcentaje; el default '50' se preserva al reactivar.
  const roundingEl = selectField(
    'price-rounding',
    [
      { value: 'exact', label: 'Exacto (techo al peso)' },
      { value: '50', label: 'Al 50' },
      { value: '100', label: 'Al 100' },
    ],
    '50',
  );
  roundingEl.disabled = true;
  roundingEl.addEventListener('change', () => {
    operationRounding =
      roundingEl.value === '50' || roundingEl.value === '100' ? roundingEl.value : 'exact';
    renderRows();
  });

  const operationEl = selectField(
    'price-op',
    [
      { value: 'set', label: 'Fijar valor' },
      { value: 'amount', label: 'Ajustar por monto' },
      { value: 'percent', label: 'Ajustar por porcentaje' },
    ],
    'set',
  );
  operationEl.addEventListener('change', () => {
    operationKind =
      operationEl.value === 'amount' || operationEl.value === 'percent' ? operationEl.value : 'set';
    // El valor no sobrevive al cambio: cada operación parsea distinto.
    valueEl.value = '';
    valueEl.step = operationKind === 'percent' ? '0.1' : '1';
    roundingEl.disabled = operationKind !== 'percent';
    renderRows();
  });

  const search = textInput('price-search');
  search.type = 'search';
  search.placeholder = 'Producto o presentación';
  search.value = query;
  search.addEventListener('input', () => {
    // Anti-goal 5: no se aplica ninguna fila que no esté a la vista.
    selection.clear();
    query = search.value;
    renderRows();
  });

  const categoryEl = selectField(
    'category-filter',
    [
      { value: 'all', label: 'Todas las categorías' },
      ...categories.map((entry) => ({ value: String(entry.id), label: entry.name })),
      { value: 'none', label: 'Sin categoría' },
    ],
    'all',
  );
  categoryEl.addEventListener('change', () => {
    selection.clear();
    categoryFilter = readCategoryFilter(categoryEl.value);
    renderRows();
  });

  // En el toolbar porque TableColumn.label es texto plano: el thead de
  // createTable no admite nodos.
  const selectAllField = checkboxField('prices-select-all', 'Seleccionar todo', false);
  const selectAll = selectAllField.querySelector<HTMLInputElement>('input[type="checkbox"]');
  if (selectAll) {
    selectAllInput = selectAll;
    selectAll.addEventListener('change', () => {
      // Solo las filas visibles: nunca una que el operador no esté viendo.
      for (const row of visibleRows()) {
        if (selectAll.checked) selection.add(row.presentationId);
        else selection.delete(row.presentationId);
      }
      renderRows();
    });
  }

  const count = h('p', { class: 'toolbar__count', role: 'status' });
  countEl = count;

  const categoryField = labeledField('Categoría', categoryEl);
  categoryField.classList.add('toolbar__field');
  const searchField = labeledField('Buscar', search);
  searchField.classList.add('toolbar__field', 'toolbar__field--search');
  const operationField = labeledField('Operación', operationEl);
  operationField.classList.add('toolbar__field');
  const valueField = labeledField('Valor', valueEl);
  valueField.classList.add('toolbar__field');
  const roundingField = labeledField('Redondeo', roundingEl);
  roundingField.classList.add('toolbar__field');

  toolbar.append(
    categoryField,
    searchField,
    operationField,
    valueField,
    roundingField,
    selectAllField,
    count,
  );

  const hint = h(
    'p',
    { class: 'hint' },
    'Números negativos disminuyen. El redondeo aplica solo al porcentaje.',
  );

  const empty = h('p', { class: 'empty' }, 'Ninguna presentación coincide con el filtro o la búsqueda.');
  empty.hidden = true;
  emptyMatches = empty;

  // Aviso para el caso "se aplicó pero el refresco falló": la vista queda
  // congelada (controles disabled, tabla vaciada) hasta recargar la página.
  const staleNotice = h(
    'p',
    { class: 'empty' },
    'Los precios se aplicaron. Recargá la página para ver la lista actualizada.',
  );
  staleNotice.hidden = true;

  const table = h('div', { class: 'table-wrap' });
  tableWrap = table;
  // La lista vive en la caja primaria (jerarquía de módulos, DESIGN.md §8);
  // los refs y los toggles hidden de empty/staleNotice siguen válidos.
  const list = h('section', { class: 'card' });
  list.append(toolbar, hint, empty, staleNotice, table);
  root.append(list);
  renderRows();
}

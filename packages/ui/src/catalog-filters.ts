import {
  ALLERGENS,
  DIETARY_TAGS,
  allergenLabel,
  dietaryTagLabel,
  filterCatalog,
} from '@carta/core';
import type {
  Allergen,
  Catalog,
  CatalogFilterResult,
  CatalogFilters,
  DietaryTag,
} from '@carta/core';
import { h, clear } from './dom';
import { createIcon, filters, search, x } from './icons';

export const NO_MATCHES_MESSAGE = 'No hay productos que coincidan con la búsqueda o los filtros.';

const EMPTY_FILTERS: CatalogFilters = { query: '', dietary: [], excludeAllergens: [] };
const FILTERS_DIALOG_ID = 'catalog-filters-dialog';

function productCountLabel(value: number): string {
  return value === 1 ? '1 producto' : `${value} productos`;
}

function makeChip(text: string, onRemove: () => void): HTMLElement {
  const removeButton = h(
    'button',
    {
      class: 'filter-chip__remove',
      type: 'button',
      'aria-label': `Quitar filtro: ${text}`,
    },
    createIcon(x),
  );
  removeButton.addEventListener('click', onRemove);
  return h('span', { class: 'filter-chip' }, text, removeButton);
}

function readChecked<T extends string>(inputs: readonly HTMLInputElement[]): T[] {
  const values: T[] = [];
  for (const input of inputs) {
    if (input.checked) values.push(input.value as T);
  }
  return values;
}

function syncChecked(inputs: readonly HTMLInputElement[], values: readonly string[]): void {
  for (const input of inputs) input.checked = values.includes(input.value);
}

interface FilterGroup {
  fieldset: HTMLFieldSetElement;
  inputs: HTMLInputElement[];
}

function hasAllergenDeclarations(catalog: Catalog): boolean {
  for (const entry of catalog.categories) {
    if (entry.products.some((product) => product.product.allergens.length > 0)) return true;
  }
  return catalog.uncategorized.some((product) => product.product.allergens.length > 0);
}

function makeGroup(
  legendText: string,
  options: readonly { value: string; label: string }[],
): FilterGroup {
  const fieldset = h('fieldset', { class: 'filters-dialog__group' });
  fieldset.append(h('legend', { class: 'filters-dialog__legend' }, legendText));
  const inputs: HTMLInputElement[] = [];
  for (const option of options) {
    const input = h('input', { type: 'checkbox', value: option.value });
    inputs.push(input);
    const label = h('label', { class: 'filters-dialog__option' }, input);
    label.append(h('span', { class: 'filters-dialog__option-name' }, option.label));
    fieldset.append(label);
  }
  return { fieldset, inputs };
}

export interface CatalogFiltersController {
  getFilters(): CatalogFilters;
  setFilters(next: CatalogFilters): void;
}

export function mountCatalogFilters(
  catalogEl: HTMLElement,
  catalog: Catalog,
  onRender: (resultsEl: HTMLElement, result: CatalogFilterResult) => void,
): CatalogFiltersController {
  const resultsEl = h('div', { class: 'catalog-filters__results' });

  if (catalog.categories.length === 0 && catalog.uncategorized.length === 0) {
    catalogEl.append(resultsEl);
    onRender(resultsEl, filterCatalog(catalog, EMPTY_FILTERS));
    return {
      getFilters: () => EMPTY_FILTERS,
      setFilters: () => {},
    };
  }

  let state: CatalogFilters = EMPTY_FILTERS;
  let result: CatalogFilterResult = filterCatalog(catalog, state);

  const dietaryGroup = makeGroup('Dietas y preferencias (incluir)', DIETARY_TAGS);
  const allergenGroup = makeGroup('Excluir productos con', ALLERGENS);
  if (!hasAllergenDeclarations(catalog)) {
    allergenGroup.fieldset.disabled = true;
    allergenGroup.fieldset.append(
      h('p', { class: 'filters-dialog__empty-note' }, 'El negocio no declaró alérgenos'),
    );
  }

  const dialog = h('dialog', {
    class: 'filters-dialog',
    id: FILTERS_DIALOG_ID,
    'aria-labelledby': 'catalog-filters-title',
  });
  const dialogTitle = h(
    'h2',
    { class: 'filters-dialog__title', id: 'catalog-filters-title' },
    'Filtros',
  );
  const dialogNotice = h(
    'p',
    { class: 'filters-dialog__notice' },
    'Los alérgenos y dietas los declara el negocio. Si tenés una alergia grave, confirmá con el local.',
  );
  const dialogCount = h('p', { class: 'filters-dialog__count', role: 'status' });
  const doneButton = h(
    'button',
    { class: 'filters-dialog__done', type: 'button' },
    'Listo',
  );
  const dialogFooter = h(
    'div',
    { class: 'filters-dialog__footer' },
    dialogNotice,
    dialogCount,
    doneButton,
  );
  dialog.append(dialogTitle, dietaryGroup.fieldset, allergenGroup.fieldset, dialogFooter);
  document.body.append(dialog);

  const bar = h('div', { class: 'catalog-filters' });

  const form = h('form', { class: 'catalog-filters__search', role: 'search' });
  form.addEventListener('submit', (event) => event.preventDefault());

  const label = h(
    'label',
    { class: 'catalog-filters__label', for: 'catalog-search' },
    'Buscar',
  );
  const input = h('input', {
    class: 'catalog-filters__input',
    type: 'search',
    id: 'catalog-search',
    placeholder: 'Buscar producto o categoría',
  });
  const clearButton = h(
    'button',
    { class: 'catalog-filters__clear', type: 'button', hidden: true },
    createIcon(x),
    h('span', {}, 'Limpiar'),
  );
  const filtersLabel = h('span', {}, 'Filtros');
  const filtersButton = h(
    'button',
    {
      class: 'catalog-filters__button',
      type: 'button',
      'aria-haspopup': 'dialog',
      'aria-controls': FILTERS_DIALOG_ID,
    },
    createIcon(filters),
    filtersLabel,
  );

  input.addEventListener('input', () => setFilters({ ...state, query: input.value }));
  clearButton.addEventListener('click', () => {
    setFilters(EMPTY_FILTERS);
    input.focus();
  });
  filtersButton.addEventListener('click', () => dialog.showModal());
  doneButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => filtersButton.focus());
  dialog.addEventListener('change', () => {
    setFilters({
      ...state,
      dietary: readChecked<DietaryTag>(dietaryGroup.inputs),
      excludeAllergens: readChecked<Allergen>(allergenGroup.inputs),
    });
  });

  form.append(
    label,
    h('div', { class: 'catalog-filters__field' }, createIcon(search), input),
    clearButton,
    filtersButton,
  );

  const count = h('p', { class: 'catalog-filters__count', role: 'status', hidden: true });
  const chips = h('div', { class: 'catalog-filters__chips', hidden: true });

  bar.append(form, count, chips);
  catalogEl.append(bar, resultsEl);

  function syncBar(): void {
    clearButton.hidden = !result.active;
    count.hidden = !result.active;
    count.textContent = productCountLabel(result.productCount);
    chips.hidden = !result.active;
    clear(chips);
    if (!result.active) return;

    const query = state.query.trim();
    if (query !== '') {
      chips.append(
        makeChip(query, () => {
          setFilters({ ...state, query: '' });
          input.focus();
        }),
      );
    }
    for (const tag of state.dietary) {
      chips.append(
        makeChip(dietaryTagLabel(tag), () => {
          setFilters({
            ...state,
            dietary: state.dietary.filter((value) => value !== tag),
          });
          input.focus();
        }),
      );
    }
    for (const allergen of state.excludeAllergens) {
      chips.append(
        makeChip(`Sin ${allergenLabel(allergen)}`, () => {
          setFilters({
            ...state,
            excludeAllergens: state.excludeAllergens.filter((value) => value !== allergen),
          });
          input.focus();
        }),
      );
    }
  }

  function syncDialog(): void {
    const selected = state.dietary.length + state.excludeAllergens.length;
    filtersLabel.textContent = selected > 0 ? `Filtros (${selected})` : 'Filtros';
    syncChecked(dietaryGroup.inputs, state.dietary);
    syncChecked(allergenGroup.inputs, state.excludeAllergens);
    dialogCount.textContent = productCountLabel(result.productCount);
  }

  function setFilters(next: CatalogFilters): void {
    state = next;
    if (input.value !== state.query) input.value = state.query;
    result = filterCatalog(catalog, state);
    syncBar();
    syncDialog();
    onRender(resultsEl, result);
  }

  setFilters(EMPTY_FILTERS);

  return {
    getFilters: () => state,
    setFilters,
  };
}

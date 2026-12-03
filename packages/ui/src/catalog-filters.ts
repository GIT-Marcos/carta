import {
  ALLERGENS,
  DIETARY_TAGS,
  allergenLabel,
  dietaryTagLabel,
  filterCatalog,
  formatPrice,
} from '@carta/core';
import type {
  Allergen,
  Catalog,
  CatalogFilterResult,
  CatalogFilters,
  DietaryTag,
} from '@carta/core';
import { h, clear } from './dom';
import { createIcon, filters, search, tagIcons, x } from './icons';
import type { IconSource } from './icons';

export const NO_MATCHES_MESSAGE = 'No hay productos que coincidan con la búsqueda o los filtros.';

const EMPTY_FILTERS: CatalogFilters = {
  query: '',
  dietary: [],
  excludeAllergens: [],
  priceMin: null,
  priceMax: null,
};
const FILTERS_DIALOG_ID = 'catalog-filters-dialog';

function productCountLabel(value: number, showing: boolean): string {
  const noun = value === 1 ? 'producto' : 'productos';
  return showing ? `Mostrando ${value} ${noun}` : `${value} ${noun}`;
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

function parsePriceBound(value: string): number | null {
  const digits = value.replace(/\D/g, '');
  return digits === '' ? null : Number(digits);
}

function priceChipLabel(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return `Precio ${formatPrice(min)} – ${formatPrice(max)}`;
  if (min !== null) return `Desde ${formatPrice(min)}`;
  if (max !== null) return `Hasta ${formatPrice(max)}`;
  return '';
}

function makePriceField(
  labelText: string,
  id: string,
): { field: HTMLDivElement; input: HTMLInputElement } {
  const input = h('input', {
    class: 'filters-dialog__price-input',
    type: 'text',
    id,
    inputmode: 'numeric',
    autocomplete: 'off',
    'aria-describedby': 'catalog-price-hint catalog-price-error',
  });
  const field = h(
    'div',
    { class: 'filters-dialog__price-field' },
    h('label', { class: 'filters-dialog__price-label', for: id }, labelText),
    h('span', { class: 'filters-dialog__price-prefix', 'aria-hidden': 'true' }, '$'),
    input,
  );
  return { field, input };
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
  options: readonly { value: string; label: string; icon: IconSource }[],
): FilterGroup {
  const fieldset = h('fieldset', { class: 'filters-dialog__group' });
  fieldset.append(h('legend', { class: 'filters-dialog__legend' }, legendText));
  const inputs: HTMLInputElement[] = [];
  for (const option of options) {
    const input = h('input', { type: 'checkbox', value: option.value });
    inputs.push(input);
    const label = h('label', { class: 'filters-dialog__option' }, input);
    // Ícono decorativo (aria-hidden): el nombre accesible es el texto visible.
    label.append(createIcon(option.icon));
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

  const dietaryGroup = makeGroup(
    'Dietas y preferencias (incluir)',
    DIETARY_TAGS.map((tag) => ({ ...tag, icon: tagIcons[tag.value] })),
  );
  const allergenGroup = makeGroup(
    'Excluir productos con',
    ALLERGENS.map((allergen) => ({ ...allergen, icon: tagIcons[allergen.value] })),
  );
  if (!hasAllergenDeclarations(catalog)) {
    allergenGroup.fieldset.disabled = true;
    allergenGroup.fieldset.append(
      h('p', { class: 'filters-dialog__empty-note' }, 'El negocio no declaró alérgenos'),
    );
  }

  const priceFieldset = h('fieldset', { class: 'filters-dialog__group' });
  priceFieldset.append(
    h('legend', { class: 'filters-dialog__legend' }, 'Precio'),
    h(
      'p',
      { class: 'filters-dialog__price-hint', id: 'catalog-price-hint' },
      'Filtra por el precio mínimo que muestra cada producto.',
    ),
  );
  const priceMin = makePriceField('Desde', 'catalog-price-min');
  const priceMax = makePriceField('Hasta', 'catalog-price-max');
  const priceMinInput = priceMin.input;
  const priceMaxInput = priceMax.input;
  const priceError = h(
    'p',
    {
      class: 'filters-dialog__price-error',
      id: 'catalog-price-error',
      role: 'alert',
      hidden: true,
    },
    'El precio mínimo no puede ser mayor que el máximo.',
  );
  priceFieldset.append(
    h('div', { class: 'filters-dialog__price-range' }, priceMin.field, priceMax.field),
    priceError,
  );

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
  const dialogBody = h(
    'div',
    { class: 'filters-dialog__body' },
    priceFieldset,
    dietaryGroup.fieldset,
    allergenGroup.fieldset,
    dialogNotice,
  );
  const dialogFooter = h(
    'div',
    { class: 'filters-dialog__footer' },
    dialogCount,
    doneButton,
  );
  dialog.append(dialogTitle, dialogBody, dialogFooter);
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
  const filtersLabel = h('span', { class: 'catalog-filters__button-label' }, 'Filtros');
  const filtersButton = h(
    'button',
    {
      class: 'catalog-filters__button',
      type: 'button',
      'aria-haspopup': 'dialog',
      'aria-controls': FILTERS_DIALOG_ID,
      'aria-label': 'Filtros',
    },
    createIcon(filters),
    filtersLabel,
  );

  for (const priceInput of [priceMinInput, priceMaxInput]) {
    priceInput.addEventListener('input', () => {
      const digits = priceInput.value.replace(/\D/g, '');
      if (priceInput.value !== digits) priceInput.value = digits;
    });
  }

  function applyPriceInputs(): boolean {
    const priceMinValue = parsePriceBound(priceMinInput.value);
    const priceMaxValue = parsePriceBound(priceMaxInput.value);
    if (priceMinValue !== null && priceMaxValue !== null && priceMinValue > priceMaxValue) {
      priceError.hidden = false;
      priceMinInput.setAttribute('aria-invalid', 'true');
      priceMaxInput.setAttribute('aria-invalid', 'true');
      return false;
    }
    priceError.hidden = true;
    priceMinInput.removeAttribute('aria-invalid');
    priceMaxInput.removeAttribute('aria-invalid');
    setFilters({ ...state, priceMin: priceMinValue, priceMax: priceMaxValue });
    return true;
  }

  input.addEventListener('input', () => setFilters({ ...state, query: input.value }));
  clearButton.addEventListener('click', () => {
    setFilters(EMPTY_FILTERS);
    input.focus();
  });
  filtersButton.addEventListener('click', () => dialog.showModal());
  doneButton.addEventListener('click', () => {
    if (!applyPriceInputs()) {
      priceMinInput.focus();
      return;
    }
    dialog.close();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => filtersButton.focus());
  dialog.addEventListener('change', (event) => {
    if (event.target === priceMinInput || event.target === priceMaxInput) {
      applyPriceInputs();
      return;
    }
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
    count.textContent = productCountLabel(result.productCount, result.active);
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
    if (state.priceMin !== null || state.priceMax !== null) {
      chips.append(
        makeChip(priceChipLabel(state.priceMin, state.priceMax), () => {
          setFilters({ ...state, priceMin: null, priceMax: null });
          filtersButton.focus();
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
    const hasPrice = state.priceMin !== null || state.priceMax !== null;
    const selected =
      state.dietary.length + state.excludeAllergens.length + (hasPrice ? 1 : 0);
    filtersLabel.textContent = selected > 0 ? `Filtros (${selected})` : 'Filtros';
    syncChecked(dietaryGroup.inputs, state.dietary);
    syncChecked(allergenGroup.inputs, state.excludeAllergens);
    priceMinInput.value = state.priceMin === null ? '' : String(state.priceMin);
    priceMaxInput.value = state.priceMax === null ? '' : String(state.priceMax);
    priceError.hidden = true;
    priceMinInput.removeAttribute('aria-invalid');
    priceMaxInput.removeAttribute('aria-invalid');
    dialogCount.textContent = productCountLabel(result.productCount, result.active);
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

import '@/components/ImageField';
import { ALLERGENS, DIETARY_TAGS } from '@carta/core';
import { listCategories } from './categories';
import { formatError } from './errors';
import {
  checkboxField,
  checkboxGroup,
  clearFormError,
  formActions,
  formErrorMessage,
  labeledBlock,
  labeledField,
  readBoolean,
  readFormSnapshot,
  readId,
  readOptionalString,
  readString,
  readValues,
  selectField,
  showFormError,
  textareaInput,
  textInput,
} from './form';
import { mountProductOptions } from './product-options';
import { mountProductPresentations } from './product-presentations';
import { findPublicPromotionsFor, promotionsWarning } from './promotion-references';
import { availabilityBlockerTitle, getProductStatus, hasActivePresentation } from './product-status';
import { supabase } from './supabase';
import { h, clear, columnHint, message, showMessage, imageField } from './ui';
import { listPresentations } from './presentations';
import type { AppContext, Category, Product, Presentation } from './types';
import { createIcon, alert, arrowLeft, check } from '@carta/ui/icons';

const PRODUCT_SELECT =
  'id, business_id, category_id, name, description, image_path, dietary_tags, allergens, sort_order, is_active, is_available, is_recommended';

export async function mountProductEditor(
  root: HTMLElement,
  ctx: AppContext,
  product: Product | null,
  onBack: () => void,
  onCreated?: () => void,
): Promise<void> {
  const businessId = ctx.business.id;
  let current = product;
  let categories: Category[] = [];
  let productPresentations: Presentation[] = [];
  let notice: string | null = null;
  let actionError: string | null = null;
  let optionShortfallMotivos: string[] = [];

  let titleEl: HTMLElement | null = null;
  let statusBadgeEl: HTMLElement | null = null;
  let statusReasonsEl: HTMLElement | null = null;
  let unsavedEl: HTMLElement | null = null;
  let noticeEl: HTMLElement | null = null;
  let actionErrorEl: HTMLElement | null = null;
  let publishButton: HTMLButtonElement | null = null;
  let availabilityButton: HTMLButtonElement | null = null;
  let visibilidadValueEl: HTMLElement | null = null;
  let ventaValueEl: HTMLElement | null = null;

  function setNotice(message: string | null): void {
    notice = message;
    if (!noticeEl) return;
    if (message == null) noticeEl.hidden = true;
    else showMessage(noticeEl, message);
  }

  function setActionError(message: string | null): void {
    actionError = message;
    if (!actionErrorEl) return;
    if (message == null) actionErrorEl.hidden = true;
    else showMessage(actionErrorEl, message);
  }

  function paintStatus(): void {
    if (!current || !statusBadgeEl || !statusReasonsEl) return;
    const category = categories.find((entry) => entry.id === current?.category_id) ?? null;
    const status = getProductStatus(current, productPresentations, category);
    statusBadgeEl.className = `state-badge state-badge--${status.kind}`;
    statusBadgeEl.textContent = status.label;
    const lines = [...status.reasons, ...optionShortfallMotivos];
    statusReasonsEl.textContent = lines.join(' · ');
    statusReasonsEl.hidden = lines.length === 0;
    if (visibilidadValueEl) {
      const visibilidad = current.is_active ? 'visible' : 'oculta';
      visibilidadValueEl.textContent = current.is_active ? 'Visible' : 'Oculta';
      visibilidadValueEl.className = `product-view__state-value product-view__state-value--${visibilidad}`;
    }
    if (ventaValueEl) {
      const venta = current.is_available ? 'disponible' : 'no-disponible';
      ventaValueEl.textContent = current.is_available ? 'Disponible' : 'No disponible';
      ventaValueEl.className = `product-view__state-value product-view__state-value--${venta}`;
    }
    if (publishButton) {
      publishButton.disabled = !current.is_active && optionShortfallMotivos.length > 0;
    }
  }

  /* El toggle de disponibilidad es un botón de acción inmediata junto a
     Ocultar: escribe el flag al instante (update targeteado, no pisa
     campos del form sin guardar). Habilitado solo con producto activo
     (incluye Borradores: prepara la venta antes de mostrarlo); oculto →
     disabled con el porqué. */
  function updateAvailability(): void {
    if (!current || !availabilityButton) return;
    const category = categories.find((entry) => entry.id === current?.category_id) ?? null;
    const label = current.is_available ? 'Marcar no disponible' : 'Marcar disponible';
    availabilityButton.replaceChildren(
      createIcon(current.is_available ? alert : check),
      h('span', {}, label),
    );
    availabilityButton.disabled = !current.is_active;
    availabilityButton.title = !current.is_active
      ? 'Mostrá el producto para poder marcarlo disponible.'
      : current.is_available
        ? 'Seguirá visible en el sitio, con el aviso.'
        : 'Vuelve a venderlo; el producto sigue visible con el aviso.';
    // La categoría neutraliza "Marcar disponible": mismo bloqueo y title que el
    // menú de fila (helper compartido). Solo activo + marcando disponible;
    // "Marcar no disponible" siempre tiene efecto.
    if (current.is_active && !current.is_available) {
      const blocker = availabilityBlockerTitle(category);
      if (blocker != null) {
        availabilityButton.disabled = true;
        availabilityButton.title = blocker;
      }
    }
    availabilityButton.setAttribute('aria-label', `${label} el producto`);
  }

  function applyProductRow(row: Product): void {
    current = row;
    if (titleEl) titleEl.textContent = row.name;
    if (publishButton) publishButton.textContent = row.is_active ? 'Ocultar' : 'Mostrar';
    paintStatus();
    updateAvailability();
  }

  function renderFatal(text: string): void {
    clear(root);
    const view = h('div', { class: 'product-view', tabindex: '-1' });
    const back = h(
      'button',
      { class: 'btn btn--link', type: 'button', 'aria-label': 'Volver a productos' },
      createIcon(arrowLeft),
      h('span', {}, 'Volver'),
    );
    back.addEventListener('click', () => onBack());
    view.append(back, message('error', text));
    root.append(view);
    view.focus();
  }

  async function togglePublication(): Promise<void> {
    if (!current) return;
    setActionError(null);

    if (current.is_active) {
      let promotionNames: string[];
      try {
        promotionNames = await findPublicPromotionsFor(businessId, {
          kind: 'product',
          id: current.id,
        });
      } catch (error) {
        console.error('[admin:product-deactivate-check]', error);
        setActionError(formatError(error));
        return;
      }
      const warning = promotionsWarning(promotionNames);
      const confirmed = window.confirm(
        `¿Ocultar "${current.name}"? Dejará de verse en el sitio. Las presentaciones, opciones e imagen se conservan.${warning ? ` ${warning}` : ''}`,
      );
      if (!confirmed) return;
      try {
        const { data, error } = await supabase
          .from('products')
          .update({ is_active: false, is_available: false })
          .eq('id', current.id)
          .eq('business_id', businessId)
          .select(PRODUCT_SELECT)
          .single();
        if (error) throw error;
        applyProductRow(data as Product);
        setNotice('Producto oculto.');
        setActionError(null);
      } catch (error) {
        console.error('[admin:product-save]', error);
        setActionError(formatError(error, 'product-save'));
      }
      return;
    }

    if (!(await loadProductPresentations())) return;

    if (!hasActivePresentation(productPresentations)) {
      setActionError('Agregá al menos una presentación activa antes de mostrarlo.');
      return;
    }

    if (optionShortfallMotivos.length > 0) {
      setActionError(optionShortfallMotivos.join(' '));
      return;
    }

    try {
      const { data, error } = await supabase
        .from('products')
        .update({ is_active: true })
        .eq('id', current.id)
        .eq('business_id', businessId)
        .select(PRODUCT_SELECT)
        .single();
      if (error) throw error;
      applyProductRow(data as Product);
      setNotice('Producto activo. Marcá Disponible para venderlo.');
      setActionError(null);
    } catch (error) {
      console.error('[admin:product-save]', error);
      setActionError(formatError(error, 'product-save'));
    }
  }

  async function toggleAvailability(): Promise<void> {
    if (!current || !current.is_active) return;
    setActionError(null);

    try {
      const { data, error } = await supabase
        .from('products')
        .update({ is_available: !current.is_available })
        .eq('id', current.id)
        .eq('business_id', businessId)
        .select(PRODUCT_SELECT)
        .single();
      if (error) throw error;
      applyProductRow(data as Product);
      setNotice(
        current.is_available ? 'Producto disponible.' : 'Producto marcado como no disponible.',
      );
    } catch (error) {
      console.error('[admin:product-save]', error);
      setActionError(formatError(error, 'product-save'));
    }
  }

  async function loadProductPresentations(): Promise<boolean> {
    if (!current) return false;
    try {
      const presentations = await listPresentations(businessId);
      productPresentations = presentations.filter((presentation) => presentation.product_id === current?.id);
      paintStatus();
      return true;
    } catch (error) {
      console.error('[admin:product-presentations]', error);
      setActionError(formatError(error));
      return false;
    }
  }

  async function refreshStatus(): Promise<void> {
    if (!current) return;
    if (await loadProductPresentations()) setActionError(null);
  }

  async function render(): Promise<void> {
    clear(root);

    try {
      categories = await listCategories(businessId);
    } catch (error) {
      console.error('[admin:product-categories]', error);
      renderFatal('No se pudieron cargar las categorías.');
      return;
    }

    if (current) {
      try {
        const presentations = await listPresentations(businessId);
        productPresentations = presentations.filter((presentation) => presentation.product_id === current?.id);
      } catch (error) {
        console.error('[admin:product-load]', error);
        renderFatal(formatError(error));
        return;
      }
    } else {
      productPresentations = [];
    }

    const view = h('div', { class: 'product-view', tabindex: '-1' });
    titleEl = h('h2', { class: 'section__title' });
    statusBadgeEl = h('span', { class: 'state-badge' });
    statusReasonsEl = h('div', { class: 'form__status' });
    unsavedEl = h('span', { class: 'product-view__unsaved' }, 'Sin guardar');
    // Píldora oculta hasta que el form tenga cambios (P5).
    unsavedEl.hidden = true;
    noticeEl = message('success');
    actionErrorEl = message('error');

    const back = h(
      'button',
      { class: 'btn btn--link', type: 'button', 'aria-label': 'Volver a productos' },
      createIcon(arrowLeft),
      h('span', {}, 'Volver'),
    );
    back.addEventListener('click', () => {
      if (!askDiscard()) return;
      ctx.setDirty(false);
      onBack();
    });

    /* Panel "Estado" (P1): cada fila nombra la propiedad que controla, su
       valor actual y la acción inmediata al lado. Reemplaza al bloque de
       acciones del header; solo existe en edición (en alta no hay estado que
       controlar). */
    let statePanel: HTMLElement | null = null;
    publishButton = null;
    availabilityButton = null;
    visibilidadValueEl = null;
    ventaValueEl = null;
    if (current) {
      publishButton = h('button', { class: 'btn btn--ghost', type: 'button' });
      publishButton.addEventListener('click', () => void togglePublication());
      availabilityButton = h('button', { class: 'btn btn--ghost', type: 'button' });
      availabilityButton.addEventListener('click', () => void toggleAvailability());
      visibilidadValueEl = h('span', { class: 'product-view__state-value' });
      ventaValueEl = h('span', { class: 'product-view__state-value' });
      statePanel = h(
        'div',
        { class: 'product-view__state' },
        h(
          'div',
          { class: 'product-view__state-head' },
          h('p', { class: 'product-view__state-title' }, 'Estado'),
          columnHint({
            label: 'Cómo funciona el estado del producto',
            lines: [
              'Mostrar u Ocultar cambia si el producto se ve en el sitio.',
              'Disponible controla si se puede comprar.',
              'Estas acciones se aplican al instante; Guardar cambios guarda los datos del formulario.',
            ],
          }),
          // El link va fuera del helper: no cambia la firma de columnHint.
          h(
            'a',
            {
              class: 'product-view__state-help',
              href: '/ayuda/#estados',
              target: '_blank',
              rel: 'noopener',
              title: 'Se abre en una pestaña nueva',
            },
            'Ver en la ayuda',
          ),
        ),
        h(
          'div',
          { class: 'product-view__state-row' },
          h('span', { class: 'product-view__state-name' }, 'Visibilidad en el sitio:'),
          visibilidadValueEl,
          publishButton,
        ),
        h(
          'div',
          { class: 'product-view__state-row' },
          h('span', { class: 'product-view__state-name' }, 'Venta:'),
          ventaValueEl,
          availabilityButton,
        ),
      );
    }

    const statusWrap = h(
      'div',
      { class: 'product-view__status' },
      h('div', { class: 'product-view__status-row' }, statusBadgeEl, unsavedEl),
      statusReasonsEl,
    );
    const header = h(
      'div',
      { class: 'product-view__header' },
      back,
      h('div', { class: 'product-view__identity' }, titleEl, statusWrap),
      ...(statePanel ? [statePanel] : []),
    );
    view.append(header, noticeEl, actionErrorEl);

    /* Bloque de foto (P2): primer bloque secundario del editor, pegado al
       encabezado. Solo en edición: en alta todavía no hay producto que
       ilustrar y la imagen se guarda al instante. */
    if (current) {
      const imageSection = h('section', { class: 'product-view__section' });
      imageSection.append(
        h(
          'header',
          { class: 'module__header' },
          h('h3', { class: 'module__subtitle' }, 'Foto del producto'),
        ),
        h('p', { class: 'hint' }, 'Se usa en todas las presentaciones. Se guarda al instante.'),
        imageField('product', current.id, current.business_id, current.image_path, current.name),
      );
      view.append(imageSection);
    }

    if (current) {
      titleEl.textContent = current.name;
      publishButton!.textContent = current.is_active ? 'Ocultar' : 'Mostrar';
      paintStatus();
    } else {
      titleEl.textContent = 'Nuevo producto';
      statusBadgeEl.className = 'state-badge state-badge--draft';
      statusBadgeEl.textContent = 'Borrador';
      statusReasonsEl.textContent = 'Todavía no está en el catálogo';
    }

    noticeEl.hidden = notice == null;
    if (notice != null) showMessage(noticeEl, notice);
    actionErrorEl.hidden = actionError == null;
    if (actionError != null) showMessage(actionErrorEl, actionError);

    const general = h('section', { class: 'product-view__section card' });
    general.append(
      h('header', { class: 'module__header' }, h('h3', { class: 'module__title' }, 'Datos del producto')),
      h('p', { class: 'hint' }, 'Datos generales, categoría y descripción del producto.'),
    );

    const form = h('form', {});
    const name = textInput('name', current?.name ?? null);
    name.required = true;
    const categoryOptions = [
      { value: '', label: 'Sin categoría' },
      ...categories.map((category) => ({ value: String(category.id), label: category.name })),
    ];
    const descriptionField = labeledField(
      'Descripción',
      textareaInput('description', current?.description ?? null),
    );
    descriptionField.classList.add('field--full');
    const dietaryField = labeledBlock(
      'Etiquetas dietarias',
      checkboxGroup('dietary_tags', DIETARY_TAGS, current?.dietary_tags ?? []),
    );
    dietaryField.classList.add('field--full');
    const allergensField = labeledBlock(
      'Alérgenos',
      checkboxGroup('allergens', ALLERGENS, current?.allergens ?? []),
    );
    allergensField.classList.add('field--full');
    const recommendedField = labeledBlock(
      'Recomendado de la casa',
      checkboxField(
        'is_recommended',
        'Señalar con una estrella junto al nombre en el sitio',
        current?.is_recommended ?? false,
      ),
    );
    recommendedField.classList.add('field--full');

    const categorySelect = selectField(
      'category_id',
      categoryOptions,
      current?.category_id != null ? String(current.category_id) : '',
    );
    const categoryField = labeledField('Categoría', categorySelect);
    const categoryHint = h(
      'p',
      { class: 'hint', id: `${categorySelect.id}-hint` },
      'Cambiar la categoría puede cambiar si el producto y sus promociones se ven en el sitio.',
    );
    categorySelect.setAttribute('aria-describedby', categoryHint.id);
    categoryField.append(categoryHint);

    const grid = h('div', { class: 'form-grid' });
    grid.append(
      labeledField('Nombre', name),
      categoryField,
      descriptionField,
      dietaryField,
      allergensField,
      recommendedField,
    );

    form.append(
      formErrorMessage(),
      h('p', { class: 'hint' }, 'Los campos con * son obligatorios.'),
      grid,
      h(
        'div',
        { class: 'save-bar' },
        formActions(current ? 'Guardar cambios' : 'Crear producto'),
      ),
    );

    let savedSnapshot = readFormSnapshot(form);
    const isDirty = (): boolean => readFormSnapshot(form) !== savedSnapshot;
    const askDiscard = (): boolean => !isDirty() || window.confirm('¿Descartar los cambios?');
    // Sección Productos: única escritora del flag mientras el editor está
    // montado → espejo exacto (Mecánica compartida, regla 2).
    form.addEventListener('input', () => ctx.setDirty(isDirty()));
    form.addEventListener('change', () => ctx.setDirty(isDirty()));
    // Píldora de cambios sin guardar (P5): refleja el mismo cálculo que el
    // dirty-guard, solo pintura. isDirty/savedSnapshot/askDiscard no cambian.
    const paintDirty = (): void => {
      if (unsavedEl) unsavedEl.hidden = !isDirty();
    };
    form.addEventListener('input', paintDirty);
    form.addEventListener('change', paintDirty);
    ctx.setDirty(false);

    if (current) {
      updateAvailability();
    }

    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    let submitting = false;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormError(form);

      const nameValue = readString(form, 'name');
      if (!nameValue) {
        showFormError(form, 'El nombre es obligatorio.');
        return;
      }

      const base = {
        name: nameValue,
        category_id: readId(form, 'category_id'),
        description: readOptionalString(form, 'description'),
        dietary_tags: readValues(form, 'dietary_tags'),
        allergens: readValues(form, 'allergens'),
        is_recommended: readBoolean(form, 'is_recommended'),
      };
      const submittedSnapshot = readFormSnapshot(form);

      if (submitting) return;
      submitting = true;
      if (submit) submit.disabled = true;

      try {
        if (current) {
          const { data, error } = await supabase
            .from('products')
            // is_available no va en el Guardar: vive en su botón de acción
            // inmediata y en el menú de fila (update parcial sin la clave).
            .update(base)
            .eq('id', current.id)
            .eq('business_id', businessId)
            .select(PRODUCT_SELECT)
            .single();
          if (error) throw error;
          applyProductRow(data as Product);
          setNotice('Cambios guardados.');
          savedSnapshot = submittedSnapshot;
          ctx.setDirty(isDirty());
          paintDirty();
          setActionError(null);
          if (submit) submit.disabled = false;
          submitting = false;
        } else {
          const { data, error } = await supabase
            .from('products')
            .insert({
              business_id: businessId,
              ...base,
              is_active: false,
              is_available: false,
            })
            .select(PRODUCT_SELECT)
            .single();
          if (error) throw error;
          current = data as Product;
          onCreated?.();
          setNotice('Producto creado como borrador.');
          setActionError(null);
          await render();
        }
      } catch (error) {
        console.error('[admin:product-save]', error);
        showFormError(form, formatError(error, 'product-save'));
        submitting = false;
        if (submit) submit.disabled = false;
      }
    });

    form.querySelector('[data-cancel]')?.addEventListener('click', () => {
      if (!askDiscard()) return;
      if (!current) {
        ctx.setDirty(false);
        onBack();
        return;
      }
      void render();
    });

    general.append(form);
    view.append(general);

    if (current) {
      const presentationsSection = h('section', { class: 'product-view__section' });
      const presentationsRoot = h('div', {});
      presentationsSection.append(presentationsRoot);
      view.append(presentationsSection);
      await mountProductPresentations(presentationsRoot, {
        product: current,
        businessId,
        onChanged: () => refreshStatus(),
      });

      const optionsSection = h('section', { class: 'product-view__section' });
      const optionsRoot = h('div', {});
      optionsSection.append(optionsRoot);
      view.append(optionsSection);
      await mountProductOptions(optionsRoot, current.id, businessId, {
        isProductActive: () => current?.is_active ?? false,
        onProductDeactivated: (row) => {
          applyProductRow(row);
          setNotice('Producto oculto.');
        },
        onShortfallsChanged: (motivos) => {
          optionShortfallMotivos = motivos;
          paintStatus();
        },
      });
    } else {
      /* Alta en dos tiempos declarada (P3): una sola línea de siguiente paso,
         en lugar de secciones placeholder que recién se desbloquean al
         guardar. */
      view.append(
        h('p', { class: 'hint' }, 'Después de guardar vas a poder agregar precios, opciones y foto.'),
      );
    }

    root.append(view);
    view.focus();
  }

  await render();
}

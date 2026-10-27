import { formatCatalogError } from './catalog-errors';
import { listCategories } from './categories';
import { duplicateProduct } from './duplicate-product';
import { formatError } from './errors';
import {
  clearFormError,
  formActions,
  formErrorMessage,
  labeledField,
  readString,
  showFormError,
  textInput,
} from './form';
import { mountProductEditor } from './product-editor';
import { getProductStatus } from './product-status';
import { supabase } from './supabase';
import { h, clear, confirmDelete, createTable, reorderCell, showFormDialog } from './ui';
import { listVariants } from './variants';
import type { AppContext, Category, Product, Variant } from './types';

const TABLE = 'products';

export async function listProducts(businessId: number): Promise<Product[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select(
      'id, business_id, category_id, name, description, image_path, dietary_tags, allergens, sort_order, is_active, is_available',
    )
    .eq('business_id', businessId)
    .order('sort_order')
    .order('name');
  if (error) throw error;
  return (data ?? []) as Product[];
}

export async function mountProducts(root: HTMLElement, ctx: AppContext): Promise<void> {
  const businessId = ctx.business.id;
  let reordering = false;
  let focusTitle = false;
  let listErrorBox: HTMLParagraphElement | null = null;

  async function moveProduct(
    product: Product,
    newIndex: number,
    reload: () => Promise<void>,
  ): Promise<void> {
    if (reordering) return;
    reordering = true;
    try {
      const { error } = await supabase.rpc('reorder_product', {
        p_product_id: product.id,
        p_new_index: newIndex,
      });
      if (error) throw error;
    } catch (error) {
      window.alert(formatError(error));
    } finally {
      reordering = false;
      await reload();
    }
  }

  async function removeProduct(product: Product): Promise<void> {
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
      if (listErrorBox) {
        listErrorBox.textContent = formatCatalogError(error, 'product-delete');
        listErrorBox.hidden = false;
      }
      return;
    }

    try {
      const { error } = await supabase.rpc('reindex_products', {
        p_business_id: businessId,
        p_category_id: product.category_id,
      });
      if (error) throw error;
    } catch (error) {
      window.alert(`El producto se borró, pero falló el reordenamiento: ${formatError(error)}`);
    }

    await renderList();
  }

  function openEditor(product: Product | null): void {
    void mountProductEditor(root, ctx, product, onBack);
  }

  function openDuplicateDialog(source: Product): void {
    const form = h('form', { class: 'modal__form' });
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
        const total = result.copiedPresentations + result.failedPresentations;
        if (result.failedPresentations > 0) {
          window.alert(
            `Se creó el borrador "${result.product.name}" con ${result.copiedPresentations} de ${total} presentaciones. Revisá las que faltan.`,
          );
        } else {
          window.alert(`Producto duplicado como borrador: "${result.product.name}".`);
        }
        await renderList();
      } catch (error) {
        if (submit) submit.disabled = false;
        showFormError(form, formatCatalogError(error, 'product-save'));
      }
    });
  }

  const onBack = (): void => {
    focusTitle = true;
    void renderList();
  };

  async function renderList(): Promise<void> {
    clear(root);

    const title = h('h2', { class: 'section__title', tabindex: '-1' }, 'Productos');
    const addButton = h('button', { class: 'btn btn--primary', type: 'button' }, 'Nuevo producto');
    addButton.addEventListener('click', () => openEditor(null));
    const header = h('div', { class: 'section__header' }, title, addButton);

    const errorBox = h('p', { class: 'form__error', role: 'alert' });
    errorBox.hidden = true;
    listErrorBox = errorBox;

    let products: Product[];
    let categories: Category[];
    let variants: Variant[];
    try {
      [products, categories, variants] = await Promise.all([
        listProducts(businessId),
        listCategories(businessId),
        listVariants(businessId),
      ]);
    } catch (error) {
      errorBox.textContent = formatError(error);
      errorBox.hidden = false;
      root.append(header, errorBox);
      return;
    }

    root.append(header, errorBox);

    if (focusTitle) {
      title.focus();
      focusTitle = false;
    }

    const variantsByProduct = new Map<number, Variant[]>();
    for (const variant of variants) {
      const list = variantsByProduct.get(variant.product_id) ?? [];
      list.push(variant);
      variantsByProduct.set(variant.product_id, list);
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

    if (sorted.length === 0) {
      root.append(h('p', { class: 'empty' }, 'No hay productos todavía.'));
      return;
    }

    const rows = sorted.map((product) => {
      const status = getProductStatus(
        product,
        variantsByProduct.get(product.id) ?? [],
        categoryById.get(product.category_id ?? -1) ?? null,
      );

      const statusCell = h(
        'td',
        {},
        h('span', { class: `state-badge state-badge--${status.kind}` }, status.label),
      );
      if (status.reasons.length > 0) {
        statusCell.append(h('div', { class: 'form__status' }, status.reasons.join(' · ')));
      }

      const scope = sorted.filter((row) => row.category_id === product.category_id);
      const index = scope.findIndex((row) => row.id === product.id);

      const actionsCell = h('td', {});
      const actions = h('div', { class: 'table__actions' });
      const open = h(
        'button',
        { class: 'btn btn--link', type: 'button', 'aria-label': `Abrir producto ${product.name}` },
        'Abrir',
      );
      open.addEventListener('click', () => openEditor(product));
      const duplicate = h(
        'button',
        {
          class: 'btn btn--link',
          type: 'button',
          'aria-label': `Duplicar producto ${product.name}`,
        },
        'Duplicar',
      );
      duplicate.addEventListener('click', () => openDuplicateDialog(product));
      const remove = h(
        'button',
        {
          class: 'btn btn--link btn--danger',
          type: 'button',
          'aria-label': `Borrar producto ${product.name}`,
        },
        'Borrar',
      );
      remove.addEventListener('click', () => void removeProduct(product));
      actions.append(open, duplicate, remove);
      actionsCell.append(actions);

      return [
        h('td', {}, product.name),
        h(
          'td',
          {},
          product.category_id != null ? (categoryById.get(product.category_id)?.name ?? '—') : '—',
        ),
        h(
          'td',
          {},
          reorderCell({
            label: product.name,
            isFirst: index <= 0,
            isLast: index === scope.length - 1,
            onMove: (delta) => void moveProduct(product, index + delta, renderList),
          }),
        ),
        statusCell,
        actionsCell,
      ];
    });

    root.append(
      h(
        'div',
        {
          class: 'table-wrap',
          role: 'region',
          'aria-label': 'Productos',
          tabindex: '0',
        },
        createTable(['Nombre', 'Categoría', 'Orden', 'Estado', 'Acciones'], rows),
      ),
    );
  }

  await renderList();
}

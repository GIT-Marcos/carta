import { supabase } from './supabase';
import '../components/ImageField';

interface Business {
  id: number;
  name: string;
  logo_path: string | null;
}

interface Product {
  id: number;
  business_id: number;
  name: string;
  image_path: string | null;
}

interface Variant {
  id: number;
  product_id: number;
  business_id: number;
  name: string;
  image_path: string | null;
}

async function requireSession(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    window.location.href = '/login';
  }
  supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) window.location.href = '/login';
  });
}

async function fetchBusinessIds(): Promise<number[]> {
  const { data, error } = await supabase.from('business_memberships').select('business_id');
  if (error) throw new Error(`No se pudieron leer las membresías: ${error.message}`);
  return [...new Set((data ?? []).map((m) => m.business_id as number))];
}

async function fetchBusinesses(ids: number[]): Promise<Business[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('businesses')
    .select('id, name, logo_path')
    .in('id', ids)
    .order('name');
  if (error) throw new Error(`No se pudieron leer los negocios: ${error.message}`);
  return (data ?? []) as Business[];
}

async function fetchProducts(ids: number[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('products')
    .select('id, business_id, name, image_path')
    .in('business_id', ids)
    .order('name');
  if (error) throw new Error(`No se pudieron leer los productos: ${error.message}`);
  return (data ?? []) as Product[];
}

async function fetchVariants(ids: number[]): Promise<Variant[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('variants')
    .select('id, product_id, business_id, name, image_path')
    .in('business_id', ids)
    .order('name');
  if (error) throw new Error(`No se pudieron leer las variantes: ${error.message}`);
  return (data ?? []) as Variant[];
}

function imageField(
  entity: 'product' | 'variant' | 'business',
  entityId: number,
  businessId: number,
  imagePath: string | null,
): HTMLElement {
  const field = document.createElement('image-field');
  field.setAttribute('entity', entity);
  field.setAttribute('entity-id', String(entityId));
  field.setAttribute('business-id', String(businessId));
  if (imagePath) field.setAttribute('image-path', imagePath);
  return field;
}

function renderProducts(
  root: HTMLElement,
  businesses: Business[],
  products: Product[],
  variants: Variant[],
): void {
  for (const business of businesses) {
    const section = document.createElement('section');
    section.className = 'business';

    const title = document.createElement('h2');
    title.className = 'business__name';
    title.textContent = business.name;
    section.append(title);

    const logoRow = document.createElement('div');
    logoRow.className = 'product';
    const logoLabel = document.createElement('span');
    logoLabel.className = 'product__name';
    logoLabel.textContent = 'Logo';
    logoRow.append(logoLabel, imageField('business', business.id, business.id, business.logo_path));
    section.append(logoRow);

    const list = document.createElement('ul');
    list.className = 'products';

    const own = products.filter((p) => p.business_id === business.id);
    for (const product of own) {
      const row = document.createElement('li');
      row.className = 'product';

      const label = document.createElement('span');
      label.className = 'product__name';
      label.textContent = product.name;
      row.append(label);
      row.append(imageField('product', product.id, product.business_id, product.image_path));

      const ownVariants = variants.filter((v) => v.product_id === product.id);
      if (ownVariants.length > 0) {
        const variantsList = document.createElement('ul');
        variantsList.className = 'variants';
        for (const variant of ownVariants) {
          const variantRow = document.createElement('li');
          variantRow.className = 'variant';
          const variantLabel = document.createElement('span');
          variantLabel.className = 'variant__name';
          variantLabel.textContent = variant.name;
          variantRow.append(
            variantLabel,
            imageField('variant', variant.id, variant.business_id, variant.image_path),
          );
          variantsList.append(variantRow);
        }
        row.append(variantsList);
      }

      list.append(row);
    }

    section.append(list);
    root.append(section);
  }
}

export async function bootstrapAdmin(root: HTMLElement): Promise<void> {
  await requireSession();
  const businessIds = await fetchBusinessIds();
  const [businesses, products, variants] = await Promise.all([
    fetchBusinesses(businessIds),
    fetchProducts(businessIds),
    fetchVariants(businessIds),
  ]);
  renderProducts(root, businesses, products, variants);
}
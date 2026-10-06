import { loadCatalog, resolveBusiness, storagePublicUrl } from '@pedidos/core';
import { clearStatus, renderCatalog, renderShell, setStatus } from '@pedidos/ui';
import type { RenderOptions } from '@pedidos/ui';
import { site } from '@/data/site';
import { supabase } from './supabase';

const IMAGE_BUCKET = 'product-images';

const options: RenderOptions = {
  imageUrl: (path) =>
    path ? storagePublicUrl(import.meta.env.PUBLIC_SUPABASE_URL, IMAGE_BUCKET, path) : null,
};

export async function bootstrapDemoSite(): Promise<void> {
  const catalogEl = document.getElementById('catalog');
  if (!catalogEl) return;

  try {
    setStatus('Cargando catálogo…');
    const business = await resolveBusiness(supabase, site.businessSlug);
    if (!business) {
      setStatus(`No se encontró el negocio "${site.businessSlug}".`);
      return;
    }
    renderShell(business, options);

    const catalog = await loadCatalog(supabase, business.id);
    clearStatus();
    renderCatalog(catalogEl, catalog, options);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'Error inesperado.');
  }
}

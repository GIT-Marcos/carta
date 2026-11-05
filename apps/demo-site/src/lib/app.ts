import { bootstrapStorefront } from '@pedidos/ui';
import { site } from '@/data/site';
import { supabase } from './supabase';

export function bootstrapDemoSite(): Promise<void> {
  return bootstrapStorefront({
    supabase,
    businessSlug: site.businessSlug,
    supabaseUrl: import.meta.env.PUBLIC_SUPABASE_URL,
    payments: site.payments,
  });
}
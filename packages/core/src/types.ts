export interface Business {
  id: number;
  name: string;
  slug: string;
  whatsapp: string | null;
  instagram: string | null;
  logo_path: string | null;
  address: string | null;
  locality: string | null;
  delivery_fee: number | null;
  delivery_fee_enabled: boolean;
  site_url?: string | null;
  panel_access_until: string | null;
  panel_access_enabled: boolean;
}

export interface Category {
  id: number;
  business_id: number;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  is_available: boolean;
}

export interface Product {
  id: number;
  business_id: number;
  category_id: number | null;
  name: string;
  description: string | null;
  image_path: string | null;
  dietary_tags: DietaryTag[];
  allergens: Allergen[];
  sort_order: number;
  is_active: boolean;
  is_available: boolean;
  is_recommended: boolean;
}

export type DietaryTag =
  | 'vegetariano'
  | 'vegano'
  | 'sin_tacc'
  | 'sin_lactosa'
  | 'sin_azucar'
  | 'picante'
  | 'keto'
  | 'sin_cerdo';

export type Allergen =
  | 'gluten'
  | 'lacteos'
  | 'huevo'
  | 'soja'
  | 'mani'
  | 'frutos_secos'
  | 'pescado'
  | 'mariscos'
  | 'mostaza'
  | 'sesamo'
  | 'apio'
  | 'sulfitos';

export interface Presentation {
  id: number;
  business_id: number;
  product_id: number;
  name: string;
  price: number;
  is_active: boolean;
  is_available: boolean;
}

export interface Promotion {
  id: number;
  business_id: number;
  name: string;
  description: string | null;
  days: number[];
  price: number;
  is_active: boolean;
  is_available: boolean;
}

export interface PromotionItem {
  promotion_id: number;
  presentation_id: number;
  quantity: number;
  business_id: number;
}

export interface OptionGroup {
  id: number;
  business_id: number;
  product_id: number;
  name: string;
  min_select: number;
  max_select: number | null;
  sort_order: number;
  is_active: boolean;
}

export interface Option {
  id: number;
  business_id: number;
  option_group_id: number;
  name: string;
  price_delta: number;
  is_default: boolean;
  sort_order: number;
  is_active: boolean;
}

export interface BusinessHour {
  business_id: number;
  day_of_week: number;
  opens_at: string; // HH:MM:SS (PostgREST)
  closes_at: string;
}

export interface BusinessHourInput {
  day_of_week: number;
  opens_at: string; // HH:MM
  closes_at: string;
}

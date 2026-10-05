export interface Business {
  id: number;
  name: string;
  slug: string;
  whatsapp: string | null;
  instagram: string | null;
  logo_path: string | null;
  palette_id: string;
}

export interface Category {
  id: number;
  business_id: number;
  name: string;
  description: string | null;
  priority: number;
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
  is_active: boolean;
  is_available: boolean;
}

export type VariantUnit = 'unidad' | 'kg' | 'lt';

export interface Variant {
  id: number;
  business_id: number;
  product_id: number;
  name: string;
  size: string | null;
  image_path: string | null;
  unit: VariantUnit;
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
  variant_id: number;
  quantity: number;
  business_id: number;
}

export interface AppContext {
  business: Business;
  updateBusinessName: (name: string) => void;
}
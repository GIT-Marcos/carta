import type { Business } from '@carta/core';

export type {
  Business,
  BusinessHour,
  BusinessHourInput,
  Category,
  Product,
  Presentation,
  Promotion,
  PromotionItem,
  OptionGroup,
  Option,
  DietaryTag,
  Allergen,
} from '@carta/core';

export interface AppContext {
  business: Business;
  updateBusinessName: (name: string) => void;
  setDirty: (dirty: boolean) => void;
  /** Navega a otra vista respetando el guard de cambios sin guardar. */
  goto?: (view: string) => void;
}
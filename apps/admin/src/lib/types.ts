import type { Business } from '@pedidos/core';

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
} from '@pedidos/core';

export interface AppContext {
  business: Business;
  updateBusinessName: (name: string) => void;
  setDirty: (dirty: boolean) => void;
}
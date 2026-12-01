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
} from './types';
export { normalizeSearchText } from './text';
export { formatPrice } from './money';
export { DAY_LABELS, DAY_DISPLAY_ORDER, daysSummary, isAvailableToday } from './days';
export { openStatus } from './hours-status';
export type { OpenStatus, OpenStatusKind, NextOpening } from './hours-status';
export { DIETARY_TAGS, ALLERGENS, dietaryTagLabel, allergenLabel } from './tags';
export type { TagOption } from './tags';
export { buildWhatsAppMessage, whatsappUrl } from './whatsapp';
export type { WhatsAppLine, WhatsAppDeliveryDetail, WhatsAppOrderDetails } from './whatsapp';
export { storagePublicUrl, cardImagePath } from './storage';
export * from './catalog';
export * from './catalog-filter';
export * from './cart';
export * from './delivery';
export { classifyBaseError } from './errors';
export type { BaseError, BaseErrorKind } from './errors';
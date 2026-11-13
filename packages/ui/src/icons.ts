import { buildLucideIconElement, buildLucideSvg } from '@lucide/icons/build';
import type { SimpleIcon } from 'simple-icons';
import { siInstagram, siWhatsapp } from 'simple-icons';

export interface IconOptions {
  size?: number | string;
  strokeWidth?: number | string;
  label?: string;
  className?: string;
}

export type IconSource = Parameters<typeof buildLucideSvg>[0];

function buildParams(options: IconOptions = {}) {
  const className = options.className ? `icon ${options.className}` : 'icon';
  const hasLabel = typeof options.label === 'string' && options.label.length > 0;

  return {
    size: options.size ?? '1em',
    strokeWidth: options.strokeWidth ?? 2,
    className,
    includeDefaultClasses: false,
    hasA11yProp: true,
    attributes: hasLabel
      ? { role: 'img', 'aria-label': options.label, focusable: 'false' }
      : { 'aria-hidden': 'true', focusable: 'false' },
  };
}

export function createIcon(icon: IconSource, options?: IconOptions): SVGElement {
  return buildLucideIconElement(document, icon, buildParams(options)) as SVGElement;
}

export function iconSvg(icon: IconSource, options?: IconOptions): string {
  return buildLucideSvg(icon, buildParams(options));
}

export {
  ShoppingCart as cart,
  X as x,
  Plus as plus,
  Minus as minus,
  Trash2 as trash,
  Search as search,
  SlidersHorizontal as filters,
  MapPin as mapPin,
  Clock as clock,
  MessageCircle as messageCircle,
  Wallet as wallet,
  Image as image,
  Tags as tags,
  Package as packageIcon,
  BadgePercent as percent,
  Store as store,
  QrCode as qrCode,
  CircleUser as user,
  LogOut as logOut,
  Pencil as pencil,
  Copy as copy,
  ArrowUp as arrowUp,
  ArrowDown as arrowDown,
  Ellipsis as ellipsis,
  ArrowLeft as arrowLeft,
  Upload as upload,
  Download as download,
  ExternalLink as externalLink,
  Check as check,
  TriangleAlert as alert,
  Info as info,
} from '@lucide/icons';

// Glifos de marca desde simple-icons (CC0); WhatsApp/Instagram son marcas de Meta.
function fromSimpleIcon(icon: SimpleIcon): IconSource {
  return {
    name: icon.slug,
    node: [['path', { d: icon.path, fill: 'currentColor', stroke: 'none' }]],
  };
}

export const whatsapp = fromSimpleIcon(siWhatsapp);
export const instagram = fromSimpleIcon(siInstagram);

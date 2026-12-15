import { buildLucideIconElement, buildLucideSvg } from '@lucide/icons/build';
import {
  Leaf,
  Vegan,
  WheatOff,
  MilkOff,
  CandyOff,
  Flame,
  Wheat,
  Milk,
  Egg,
  Bean,
  Nut,
  Fish,
  Shell,
  FlaskConical,
  Drumstick,
} from '@lucide/icons';
import type { SimpleIcon } from 'simple-icons';
import { siInstagram, siWhatsapp } from 'simple-icons';
import type { Allergen, DietaryTag } from '@carta/core';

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
  CircleHelp as help,
  Star as star,
  LayoutGrid as layoutGrid,
  List as list,
} from '@lucide/icons';

// Tags dietarios y alérgenos (Lucide, ISC).
export {
  Leaf as leaf,
  Vegan as vegan,
  WheatOff as wheatOff,
  MilkOff as milkOff,
  CandyOff as candyOff,
  Flame as flame,
  Wheat as wheat,
  Milk as milk,
  Egg as egg,
  Bean as bean,
  Nut as nut,
  Fish as fish,
  Shell as shell,
  FlaskConical as flaskConical,
  // keto: alias previsto por el brief §4 (ver tagIcons).
  Drumstick as drumstick,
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

// Tags vendorizados (grid 24×24, solo trazos): los hijos van sin fill/stroke
// para heredar los defaults del root (fill:none, stroke:currentColor,
// stroke-width:2, linecap/linejoin:round), igual que los iconos Lucide.

// mani — arte propio (grid 24×24, trazos): cacahuate inclinado con guiones de cáscara.
const maniIcon: IconSource = {
  name: 'mani',
  node: [
    [
      'path',
      {
        d: 'M9.2 11.8C8 10.4 7.4 9.2 8 7.6C8.8 5.5 10.5 4.6 12 4.6C13.5 4.6 15.2 5.5 16 7.6C16.6 9.2 16 10.4 14.8 11.8C16.4 12.4 17.2 13.8 17.2 15.6C17.2 18.6 14.9 20.8 12 20.8C9.1 20.8 6.8 18.6 6.8 15.6C6.8 13.8 7.6 12.4 9.2 11.8Z',
        transform: 'rotate(-28 12 12.7)',
      },
    ],
    ['path', { d: 'M10.2 15.8 11.6 15.3', transform: 'rotate(-28 12 12.7)' }],
    ['path', { d: 'M12.9 17.9 14.4 17.3', transform: 'rotate(-28 12 12.7)' }],
  ],
};

// sin_cerdo — adaptado de «Lucide» (icono Bacon + tacha diagonal), licencia ISC.
const sinCerdoIcon: IconSource = {
  name: 'sin_cerdo',
  node: [
    [
      'path',
      {
        d: 'M2.795 16.804c-.789-.79-1.09-2.018-.442-2.928 1.933-2.713 4.414-1.05 6.145-5.378 1.868-4.67 4.608-2.366 6.592-6.107.218-.412.78-.53 1.11-.2l5.005 5.005c.789.79 1.09 2.018.442 2.928-1.933 2.713-4.414 1.05-6.145 5.378-1.868 4.67-4.608 2.366-6.591 6.107-.22.412-.78.53-1.11.2z',
      },
    ],
    ['path', { d: 'M4.5 18.5c2-5 5-2 7-7s5-2 7-7' }],
    ['path', { d: 'M2 2 22 22' }],
  ],
};

// mostaza — arte propio (grid 24×24, trazos): botella squeezy con pico.
const mostazaIcon: IconSource = {
  name: 'mostaza',
  node: [
    [
      'path',
      {
        d: 'M8.6 9.4 15.4 9.4A2 2 0 0 1 17.4 11.4L17.4 18.5A2 2 0 0 1 15.4 20.5L8.6 20.5A2 2 0 0 1 6.6 18.5L6.6 11.4A2 2 0 0 1 8.6 9.4Z',
      },
    ],
    ['path', { d: 'M10 9.4 11.85 4.6 12.15 4.6 14 9.4' }],
  ],
};

// sesamo — arte propio (grid 24×24, trazos): tres semillas en diagonal.
const sesamoIcon: IconSource = {
  name: 'sesamo',
  node: [
    ['ellipse', { cx: 6.8, cy: 16.2, rx: 1.8, ry: 3.1, transform: 'rotate(-45 6.8 16.2)' }],
    ['ellipse', { cx: 12, cy: 12, rx: 1.8, ry: 3.1, transform: 'rotate(-45 12 12)' }],
    ['ellipse', { cx: 17.2, cy: 7.8, rx: 1.8, ry: 3.1, transform: 'rotate(-45 17.2 7.8)' }],
  ],
};

// apio — arte propio (grid 24×24, trazos): tallo acostillado en diagonal con penacho.
const apioIcon: IconSource = {
  name: 'apio',
  node: [
    [
      'path',
      {
        d: 'M10.6 20.5 10.6 9A1.4 1.4 0 0 1 13.4 9L13.4 20.5Z',
        transform: 'rotate(40 12 12)',
      },
    ],
    ['path', { d: 'M10.6 11.5 13.4 11.5', transform: 'rotate(40 12 12)' }],
    ['path', { d: 'M10.6 14.5 13.4 14.5', transform: 'rotate(40 12 12)' }],
    ['path', { d: 'M10.6 17.5 13.4 17.5', transform: 'rotate(40 12 12)' }],
    ['path', { d: 'M14.1 9.0 C13.9 7.2 14.7 5.5 16.3 4.5 C17.2 6.0 16.4 7.9 14.6 9.0 Z' }],
    ['path', { d: 'M14.7 9.4 C16.3 8.9 18.0 9.2 19.2 10.4 C18.1 11.7 16.2 11.3 14.8 10.0 Z' }],
  ],
};

// keto → drumstick (decisión registrada, Tarea 1): el arte propio probado
// (silueta de aguacate/grasa) no representó el tag con claridad en el render
// a 14 px; se usa el alias Lucide previsto por el brief §4.
export const tagIcons: Record<DietaryTag | Allergen, IconSource> = {
  vegetariano: Leaf,
  vegano: Vegan,
  sin_tacc: WheatOff,
  sin_lactosa: MilkOff,
  sin_azucar: CandyOff,
  picante: Flame,
  keto: Drumstick,
  sin_cerdo: sinCerdoIcon,
  gluten: Wheat,
  lacteos: Milk,
  huevo: Egg,
  soja: Bean,
  mani: maniIcon,
  frutos_secos: Nut,
  pescado: Fish,
  mariscos: Shell,
  mostaza: mostazaIcon,
  sesamo: sesamoIcon,
  apio: apioIcon,
  sulfitos: FlaskConical,
};

import type { ImageMetadata } from 'astro';

import demoDesktop from '@/assets/images/demo-desktop.jpg';
import demoMobile from '@/assets/images/demo-mobile.png';
import panelDesktop from '@/assets/images/panel-desktop.png';
import preciosPanelDesktop from '@/assets/images/precios-panel-desktop.png';
import promocionesMobile from '@/assets/images/promociones-mobile.png';

export interface FeatureItem {
  title: string;
  description: string;
}

export interface StepItem {
  title: string;
  description: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface ShotItem {
  src: ImageMetadata;
  alt: string;
}

export interface PanelShotItem extends ShotItem {
  caption: string;
}

export interface PanelShots {
  products: PanelShotItem;
  prices: PanelShotItem;
  promotions: PanelShotItem;
}

export const siteMeta = {
  name: 'RapiCarta',
  tagline: 'Tu carta, siempre al día.',
  title: 'RapiCarta — Sitio web y carta digital para tu negocio gastronómico',
  description:
    'Sitios web a medida para negocios gastronómicos: carta digital siempre al día, pedidos armados para WhatsApp y sin comisiones. Trabajo a distancia para cualquier ubicación.',
  url: 'https://rapicarta.pages.dev',
  ogImage: '/og-image.png',
  ogImageWidth: 1024,
  ogImageHeight: 1024,
} as const;

const whatsappNumber = '5493512477639';

function whatsappLink(message: string): string {
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export const links = {
  demo: 'https://rapicarta-demo.pages.dev',
  whatsapp: whatsappLink(
    'Hola, vi la página de RapiCarta y quiero una carta digital para mi negocio.',
  ),
  portfolio: 'https://marcos-portfolio-dev.vercel.app/',
} as const;

export const navLinks: readonly { label: string; href: string }[] = [
  { label: 'Demo', href: '#demo' },
  { label: 'Módulos', href: '#modulos' },
  { label: 'Precio', href: '#precio' },
  { label: 'Preguntas', href: '#faq' },
];

export const modules: readonly FeatureItem[] = [
  {
    title: 'Catálogo en vivo',
    description:
      'Tu carta siempre actualizada, con categorías, productos y precios visibles desde el primer momento.',
  },
  {
    title: 'Búsqueda y filtros',
    description:
      'Tus clientes encuentran rápido lo que buscan y pueden filtrar por dietas o alérgenos.',
  },
  {
    title: 'Promociones',
    description:
      'Destacá combos, descuentos o sugerencias del día en un lugar visible dentro de la carta.',
  },
  {
    title: 'Grupos de opciones',
    description:
      'Variantes y agregados organizados por producto para que cada pedido quede claro.',
  },
  {
    title: 'Carrito que arma el mensaje de WhatsApp',
    description:
      'El cliente elige sus productos y el carrito prepara el mensaje listo para enviar por WhatsApp.',
  },
  {
    title: 'Horarios',
    description:
      'Mostrá los días y horarios de atención para que tus clientes sepan cuándo encontrarte.',
  },
  {
    title: 'QR y PDF del menú',
    description:
      'Generá un QR para compartir en mesas o redes y un PDF de tu carta cuando lo necesites.',
  },
  {
    title: 'Vista de lista y grilla',
    description:
      'Permite al cliente elegir el tipo de vista del catálogo en vivo según su comodidad.',
  },
];

export const panelFeatures: readonly string[] = [
  'Productos, categorías y presentaciones',
  'Precios en lote',
  'Disponibilidad por producto',
  'Promociones',
  'Horarios',
  'Imágenes optimizadas',
  '1–2 usuarios de panel',
];

export const steps: readonly StepItem[] = [
  {
    title: 'Nos pasás tu material',
    description: 'El negocio pasa carta, logo y fotos.',
  },
  {
    title: 'Armamos y publicamos tu sitio',
    description:
      'RapiCarta arma y publica el sitio. Estimado: 7–10 días hábiles desde que recibió el material completo.',
  },
  {
    title: 'Revisión y ajustes',
    description: 'Revisás el resultado y hacemos los ajustes acordados.',
  },
];

export const scope: readonly string[] = [
  'Hasta 60 productos / 100 presentaciones',
  'Fotos aportadas por el negocio (optimizadas, sin sesión de fotos)',
  '1 ronda de ajustes',
  '1–2 usuarios de panel',
];

export interface PricingPlan {
  name: string;
  description: string;
  price: string;
  highlights?: readonly string[];
  panelNote: string;
  whatsappUrl: string;
}

const sitePrice = '$50.000';
const planBase: readonly string[] = scope.slice(0, 3);

export const pricing = {
  siteFrom: sitePrice,
  planBase,
  plans: [
    {
      name: 'Sitio carta web solo',
      description: 'Tu sitio web con la carta digital, sin acceso al panel de edición.',
      price: sitePrice,
      panelNote: 'Sin panel: los cambios los hace RapiCarta y se cotizan aparte',
      whatsappUrl: whatsappLink('Hola, vi la página de RapiCarta y quiero el plan Sitio solo.'),
    },
    {
      name: 'Sitio carta web + 6 meses de panel',
      description: 'Tu sitio web con la carta digital y 6 meses de acceso al panel de edición.',
      price: '$80.000',
      panelNote: 'Panel por 6 meses (1–2 usuarios de panel)',
      whatsappUrl: whatsappLink('Hola, vi la página de RapiCarta y quiero el plan Sitio + 6 meses.'),
    },
    {
      name: 'Sitio carta web + 12 meses de panel',
      description: 'Tu sitio web con la carta digital y 12 meses de acceso al panel de edición.',
      price: '$95.000',
      highlights: ['Ahorrás $15.000', 'Equivale a $3.750/mes'],
      panelNote: 'Panel por 12 meses (1–2 usuarios de panel)',
      whatsappUrl: whatsappLink('Hola, vi la página de RapiCarta y quiero el plan Sitio + 12 meses.'),
    },
  ] as readonly PricingPlan[],
  payment: 'Pago 50% al aprobar y 50% al publicar.',
  note: 'Precios de referencia. El alcance final se cotiza según lo que elija tu negocio.',
};

export const limits: readonly string[] = [
  'No es un sistema de pedidos ni de pagos online.',
  'No cobra comisiones por venta.',
  'No hay app para el comensal.',
  'Sin SLA formal.',
  'Si no se renueva el panel, el sitio público sigue online y solo se suspende la edición.',
  'No se almacenan datos de clientes finales: solo del negocio y sus miembros.',
];

export const techFeatures: readonly FeatureItem[] = [
  {
    title: 'Catálogo en vivo',
    description: 'Los cambios de tu carta se reflejan en el sitio sin reimprimir ni republicar a mano.',
  },
  {
    title: 'Diseño responsive',
    description: 'La carta digital y el panel de administración estan adaptados para ser usados en cualquier dispositivo como PC, celular o tablet.',
  },
  {
    title: 'Sin registro de datos de comensales',
    description: 'Tus clientes no necesitan crear cuentas ni dejan datos personales en el sitio.',
  },
  {
    title: 'Accesibilidad WCAG',
    description: 'La carta digital cumple con los estándares de accesibilidad internacionales en diseño web.',
  },
];

export const faq: readonly FaqItem[] = [
  {
    question: '¿Mis clientes tienen que bajar una app?',
    answer:
      'No. Escanean el QR o abren el link en el navegador y ven tu carta al instante. No necesitan instalar nada ni crear una cuenta.',
  },
  {
    question: '¿Puedo cambiar los precios yo?',
    answer:
      'Sí, si contratás el panel: podés editar productos, precios y disponibilidad cuando quieras. Si contratás solo la carta, los cambios los hace RapiCarta.',
  },
  {
    question: '¿Cobran comisión por pedido?',
    answer:
      'No. RapiCarta no cobra comisiones por venta: el pedido se cierra directamente por WhatsApp con tu negocio.',
  },
  {
    question: '¿Cuánto tarda en estar listo?',
    answer:
      'El estimado es de 7–10 días hábiles desde que recibimos el material completo: carta, logo y fotos.',
  },
  {
    question: '¿Puedo contratar solo la carta sin panel?',
    answer:
      'Sí. Podés contratar solo la carta sin panel: los cambios los hace RapiCarta y se cotizan aparte.',
  },
  {
    question: '¿Qué pasa cuando vence el panel?',
    answer:
      'El sitio público sigue online y solo se suspende la edición desde el panel. Si querés seguir administrando tu carta, renovás el panel.',
  },
  {
    question: '¿Puedo usar mi dominio propio?',
    answer:
      'Es opcional y se cotiza aparte. Por defecto el sitio se publica en un dominio de RapiCarta.',
  },
  {
    question: '¿Quiénes cargan la carta y las fotos?',
    answer:
      'El negocio aporta la carta, el logo y las fotos; RapiCarta se encarga de armar y publicar el sitio. Las fotos se optimizan, sin sesión de fotos.',
  },
  {
    question: '¿Atienden en mi ciudad?',
    answer: 'Se trabaja a distancia para cualquier ubicación.',
  },
  {
    question: '¿Hacen pedidos o cobros online?',
    answer:
      'No. El sitio es una carta digital: el carrito arma el mensaje con tu pedido y el cierre se hace por WhatsApp. No se procesan pagos online.',
  },
];

export const demoShots: readonly ShotItem[] = [
  {
    src: demoDesktop,
    alt: 'Vista de escritorio de la carta digital de la demo, con categorías, fotos de productos y precios.',
  },
  {
    src: demoMobile,
    alt: 'Vista mobile de la carta digital de la demo, con promociones y buscador.',
  },
];

export const panelShots: PanelShots = {
  products: {
    src: panelDesktop,
    alt: 'Vista del panel de administración de RapiCarta con la lista de productos del negocio demo.',
    caption: 'Productos',
  },
  prices: {
    src: preciosPanelDesktop,
    alt: 'Vista de la pantalla de Precios del panel de administración, con ajuste de precios en lote para la categoría Empanadas.',
    caption: 'Precios en lote',
  },
  promotions: {
    src: promocionesMobile,
    alt: 'Vista mobile del panel de administración con la lista de promociones del negocio demo.',
    caption: 'Promociones (mobile)',
  },
};

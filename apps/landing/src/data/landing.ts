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
  src: string;
  width: number;
  height: number;
  alt: string;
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

export const links = {
  demo: 'https://rapicarta-demo.pages.dev',
  whatsapp:
    'https://wa.me/5493512477639?text=Hola%2C%20vi%20la%20p%C3%A1gina%20de%20RapiCarta%20y%20quiero%20una%20carta%20digital%20para%20mi%20negocio.',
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
    title: 'Etiquetas dietarias y alérgenos',
    description:
      'Identificá opciones vegetarianas, veganas, sin TACC u otras etiquetas relevantes.',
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
      'RapiCarta arma y publica el sitio. Estimado: 5–7 días hábiles desde que recibió el material completo.',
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

export const pricing = {
  siteFrom: '$50.000',
  panelMonthly: '$5.000/mes',
  panelMinMonths: 6,
  panel6: '$30.000',
  panel12: '$45.000',
  panel12Equivalent: '$3.750/mes',
  combos: [
    { label: 'Sitio + panel 6 meses', total: '$80.000' },
    { label: 'Sitio + panel 12 meses', total: '$95.000' },
  ],
  payment: 'Pago 50% al aprobar y 50% al publicar.',
  note: 'Precios de referencia con IVA incluido. El alcance final se cotiza según lo que elija tu negocio.',
} as const;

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
    title: 'Sitio estático y rápido',
    description: 'Las páginas se sirven ya armadas, así que cargan rápido y son simples de mantener.',
  },
  {
    title: 'Catálogo en vivo',
    description: 'Los cambios de tu carta se reflejan en el sitio sin reimprimir ni republicar a mano.',
  },
  {
    title: 'Datos aislados por negocio',
    description: 'La información de cada negocio queda separada y no se mezcla con la de otros.',
  },
  {
    title: 'Sin registro de datos de comensales',
    description: 'Tus clientes no crean cuentas ni dejan datos personales en el sitio.',
  },
  {
    title: 'HTTPS y cabeceras de seguridad',
    description: 'El sitio se publica con conexión cifrada y cabeceras que refuerzan la seguridad del navegador.',
  },
  {
    title: 'Sin cookies de seguimiento ni analytics',
    description: 'No usamos cookies de seguimiento ni herramientas de analítica.',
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
      'El estimado es de 5–7 días hábiles desde que recibimos el material completo: carta, logo y fotos.',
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
    answer: 'Trabajo a distancia para cualquier ubicación.',
  },
  {
    question: '¿Hacen pedidos o cobros online?',
    answer:
      'No. El sitio es una carta digital: el carrito arma el mensaje con tu pedido y el cierre se hace por WhatsApp. No se procesan pagos online.',
  },
];

export const demoShots: readonly ShotItem[] = [
  {
    src: '/images/demo-desktop.jpg',
    width: 1400,
    height: 787,
    alt: 'Vista de escritorio de la carta digital de la demo, con categorías, fotos de productos y precios.',
  },
  {
    src: '/images/demo-mobile.png',
    width: 347,
    height: 747,
    alt: 'Vista mobile de la carta digital de la demo, con promociones y buscador.',
  },
];

export const panelShot: ShotItem = {
  src: '/images/panel-desktop.png',
  width: 1919,
  height: 1079,
  alt: 'Vista del panel de administración de RapiCarta con la lista de productos del negocio demo.',
};

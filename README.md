Decisiones de arquitectura — Plataforma de pedidos y catálogo.

# 1. Objetivo del proyecto

El sistema será una plataforma web para negocios gastronómicos que permita publicar y administrar su catálogo de productos y facilitar la generación de pedidos. Los negocios tienen posibilidad de modificar los datos de los productos que estos venden mediante un panel de administrador; los clientes únicamente agregan al carro para poder enviar un mensaje de WhatsApp al negocio. Se gestionan sesiones de negocios; no se gestionan sesiones de clientes.

El cliente final puede:

- consultar el catálogo;
- seleccionar productos;
- seleccionar variantes, tamaños o cantidades;
- agregar productos al carrito;
- consultar el total;
- enviar el pedido al negocio mediante WhatsApp.

El negocio puede:

- administrar productos;
- modificar precios;
- administrar variantes;
- administrar promociones;
- activar o desactivar productos;
- gestionar la información relevante de su catálogo desde un panel administrativo.

El sistema **no es un sistema completo de gestión de pedidos ni de pagos**; se evita deliberadamente introducir gestión de pagos al alcance del proyecto.

El modelo de negocio que sostiene la plataforma se describe en §20.

---

# 2. Principios

La información persistente del catálogo está almacenada en PostgreSQL mediante Supabase.
El frontend no es una fuente de verdad.
El navegador podrá mantener temporalmente el estado del carrito, pero ese estado no constituye información persistente del sistema.

---

# 3. Stack tecnológico

La arquitectura base es:

**Frontend / aplicación web**

- Astro 7 (SSG)
- TypeScript
- Node.js ≥ 22.12.0
- `@astrojs/sitemap` (storefront)

**Backend / infraestructura de datos**

- Supabase
- PostgreSQL
- Supabase Auth
- Supabase Storage cuando sean necesarias imágenes u otros archivos
- Supabase Row Level Security (RLS)

No se implementa una API backend propia; la API proporcionada por Supabase es suficiente para las operaciones normales de la aplicación.

### Estilos

Los estilos se definen en §14 (Estilos y theming).

---

# 4. Arquitectura multi-negocio

Se utiliza un modelo **multi-tenant dentro de una única base de datos PostgreSQL** en lugar de un proyecto Supabase independiente para cada negocio. Por esto, cada negocio es una entidad dentro de la misma base de datos.

Conceptualmente:

```
Supabase
└── PostgreSQL
    ├── Negocio A
    ├── Negocio B
    ├── Negocio C
    └── ...
```

---

# 5. Aislamiento de datos entre negocios

Los datos de distintos negocios nunca deben mezclarse. El aislamiento no depende exclusivamente del frontend.

Cada dato perteneciente a un negocio debe estar asociado, directa o indirectamente, a ese negocio.

El sistema utiliza `business_id` como identificador del tenant cuando corresponde.

Conceptualmente:

```
Business
 ├── Categories
 ├── Products
 │    └── Variants
 └── Promotions
      └── Promotion items
```

Las relaciones entre entidades deberán respetar el límite del negocio.

```
Promoción del negocio A
       ↓
solo puede contener
       ↓
productos del negocio A
```

No es suficiente con agregar `business_id` a las tablas: las relaciones y restricciones deben diseñarse para evitar referencias cruzadas entre tenants. El mecanismo implementado se describe en §8.

---

# 6. Seguridad

Row Level Security es la capa principal de seguridad.

La seguridad debe garantizar que un usuario autenticado solamente puede acceder a lo que su negocio le compete (ver punto 5) sin posibilidad de lectura o escritura sobre datos de otros negocios.

El frontend no es considerado una frontera de seguridad.

Aunque el cliente pueda enviar identificadores de negocio, producto u otros datos manipulables, PostgreSQL/RLS deberá impedir operaciones no autorizadas.

---

# 7. Quiénes usan el sistema

## Usuarios

Son las personas que trabajan en los negocios, se estiman 1-3 por negocio; se gestionarán mediante Supabase Auth.

```
Usuario
   │
   ▼
Business Membership
   │
   ▼
Negocio
```

Esto permite que un usuario pueda pertenecer a un único negocio, pero mantiene abierta la posibilidad de que en el futuro un usuario pueda administrar varios negocios.

Todos los miembros del negocio tienen los mismos permisos (un solo rol, sin jerarquías); decisión: ADR 0003 (`docs/adr/`).

## Clientes

Son las personas que están interesadas en comprarle a los negocios. Solo tienen acceso a la tienda pública; no necesitan registrarse, solo agregan cosas al carro y avisan al negocio.

## Separación entre tienda y administración

Hay un backend compartido, un panel central y una tienda independiente por negocio:

```
Supabase (1 backend multi-tenant)
   │
   ├── Admin central (1 app, 1 dominio; RLS aísla por negocio)
   └── Tiendas (N apps independientes; 1 build por negocio)
         ├── pizzeriamaria.com
         └── hamburgueseria-juan.com
```

Los sitios personalizados (x-site, §20) siguen el mismo esquema conceptual: trabajo a medida, con build y dominio propios.

El admin es una herramienta interna compartida, orientada al negocio.

Las tiendas son la cara pública independiente de cada negocio, orientada al cliente final.

Ambas utilizan el mismo backend y el mismo modelo de datos.

---

# 8. Modelo de datos (resumido)

El esquema completo vive en `supabase/migrations/` (fuente de verdad). Este resumen documenta las decisiones de diseño que lo atraviesan.

## Entidades

- **`businesses`** — el tenant. `slug` legible y único (identificador público, §17), `whatsapp`, `instagram`, `logo_path` y `palette_id` (elección de paleta, §14).
- **`business_memberships`** — relación usuario-negocio (PK `user_id` + `business_id`). Permite un negocio por usuario y deja abierta la multi-membresía (§7).
- **`categories`** — categorías opcionales del catálogo.
- **`products`** — el plato, sin precio propio (§9); `category_id` nullable.
- **`variants`** — la unidad vendible con `price`; `unit` restringida a `('unidad', 'kg', 'lt')`.
- **`promotions`** — precio propio y `days` (`integer[]`, 0=domingo … 6=sábado, `{}` = todos los días; convención de §10).
- **`promotion_items`** — variantes con `quantity` que componen una promoción.

## Aislamiento entre tenants (§5)

- Toda entidad del catálogo lleva `business_id`.
- Se combinan `unique(id, business_id)` + **foreign keys compuestas** (`products→categories`, `variants→products`, `promotion_items→promotions`/`variants`) para que las referencias nunca crucen de negocio.

## Estados y borrado (§11)

- Cada entidad tiene `is_active` e `is_available`, con check `is_active or not is_available` (lo inactivo no puede estar disponible).
- Borrado físico: `cascade` (variantes al borrar producto, items al borrar promoción, hijos al borrar negocio), `set null` (categoría al borrar) y `restrict` (variante que pertenece a una promoción).

---

# 9. Catálogo

El catálogo es la parte central del sistema.

Las entidades principales son:

- negocios
- categorías
- productos
- variantes
- promociones
- elementos de promociones

La estructura permite representar productos vendibles, similares a un detalle de venta:

- por unidad
- por peso
- con diferentes tamaños
- con diferentes precios según variante

Ejemplo conceptual:

```
Hamburguesa
 ├── Mediana
 ├── Grande
 └── XL

Ñoquis
 └── precio por kg

Empanada
 └── precio por unidad
```

El modelo separa el **producto** (el plato, sin precio propio) de la **variante** (la unidad vendible, con precio, tamaño y unidad de medida). Un producto sin variantes no es vendible y no se muestra en la tienda. Las categorías son opcionales: un producto puede no pertenecer a ninguna. Las variantes de comidas y bebidas son **una única entidad**; la distinción entre ambos tipos no es estructural.

---

# 10. Promociones

Las promociones se tratan como una entidad propia.

Una promoción está compuesta por **variantes específicas** de comidas y/o bebidas, cada una con su **cantidad**.

Ejemplo:

```
Combo familiar

2 × Hamburguesa Grande
1 × Papas
2 × Gaseosas

Precio final: $X
```

El precio de la promoción es independiente de la suma de los precios individuales.

Una promoción puede estar restringida a **determinados días de la semana**; fuera de esos días no puede agregarse al carrito. Sin restricción, vale todos los días. La convención de días es la de `JS Date.getDay()`: 0=domingo, 1=lunes, 2=martes, 3=miércoles, 4=jueves, 5=viernes, 6=sábado; un array vacío `{}` vale todos los días (§8).

Las relaciones entre promociones y variantes están restringidas al mismo negocio: un negocio nunca podrá incorporar variantes de otro negocio en una promoción.

---

# 11. Estados de catálogo, disponibilidad y borrado

Cada elemento del catálogo (categorías, productos, variantes y promociones) tiene dos estados independientes:

- **Activo / inactivo** (`is_active`) — decide la **visibilidad**. Lo inactivo solo lo ve el negocio en el panel; no aparece en la tienda.
- **Disponible / no disponible** (`is_available`) — decide la **vendibilidad**. Lo no disponible sigue visible al cliente con un indicador ("no disponible por ahora").

La combinación determina qué ve cada uno:

```
estado                       cliente            admin
activo + disponible          ✓ se vende         ✓
activo + no disponible       ✓ con aviso        ✓
inactivo                     —                  ✓
```

La **visibilidad** está garantizada por RLS: la RLS anon solo expone lo activo (con cadena de visibilidad por categoría, §13). Un producto inactivo, o cuya categoría está inactiva, no se muestra en la tienda.

La **disponibilidad** es por entidad: producto y variante tienen su propio `is_available`. La RLS no filtra por disponibilidad; el cliente la interpreta en la tienda (§13). Que un producto sin ninguna variante activa no se muestre (no es vendible) es una **regla del frontend**, no de la base.

## Borrado

No existe borrado lógico (soft-delete). El borrado es **físico, definitivo e irreversible**, y sus reglas están garantizadas por la base de datos, no solo por la interfaz:

- **Categoría**: al borrarse, sus productos se conservan (quedan sin categoría).
- **Producto**: el borrado arrastra a sus variantes. No se puede borrar si alguna de sus variantes pertenece a una promoción.
- **Variante**: no se puede borrar si pertenece a una promoción.
- **Promoción**: el borrado elimina también sus elementos.
- **Imagen de producto**: se borra siguiendo las reglas de §18 (primero la referencia en la base, luego el archivo).

---

# 12. Pedidos y carrito

**No se almacenan pedidos en base de datos**.

El flujo es:

```
Catálogo
   ↓
Carrito
   ↓
Generación del mensaje
   ↓
WhatsApp
   ↓
Negocio
```

No existe pasarela de pago o gestión de pago en todo el sistema; el sistema no tiene responsabilidad sobre nada relacionado a la gestión de pagos.
El carrito permite cargar productos, mostrar información de la compra y redactar un mensaje predeterminado de WhatsApp para hacer el pedido. Este es temporal y pertenece al navegador del cliente.
El negocio recibe el pedido en WhatsApp y continúa allí el proceso de confirmación.

El sistema almacena en el carrito principalmente referencias a:

- producto
- variante
- cantidad

El carrito no es considerado la fuente de verdad del precio; el catálogo de Supabase será la referencia para la información vigente del producto.

---

# 13. Renderizado de la tienda: SSG shell + catálogo en vivo

**Estado actual**: cada tienda se genera como **sitio estático (SSG)** cuyo build produce únicamente el **shell**: estructura HTML/CSS, theming y branding del negocio (§14), metadata y SEO base, e identidad del tenant (`business_id`). El **catálogo** (categorías, productos, variantes y promociones) **no se congela en el build**: se consulta en **runtime desde el navegador** contra Supabase con la key publishable, filtrando por `business_id`. La RLS anon es la frontera de visibilidad: solo el catálogo activo es legible; la disponibilidad (`is_available`) la interpreta el cliente en la tienda. El build por tenant (`PUBLIC_BUSINESS_SLUG`) identifica el negocio e inyecta su identidad; no contiene una copia del catálogo. Los cambios del panel se reflejan al instante, sin rebuild.

Decisión completa, tradeoff (SEO de productos limitado) y alternativas descartadas: **ADR 0001** (`docs/adr/0001-renderizado-ssg-shell-catalogo-en-vivo.md`).

## Fuente de datos del catálogo

La tienda consulta el catálogo desde Supabase **en runtime, desde el navegador**; el panel administrativo modifica ese mismo catálogo.

```
               PostgreSQL
              /          \
             /            \
        Tienda             Admin
```

No existen copias independientes del catálogo que deban sincronizarse: la tienda y el admin leen/escriben la misma fuente, en el mismo estado vigente.

---

# 14. Estilos y theming

## Decisiones de estilos

- **CSS nativo**, sin frameworks de estilos (ni Tailwind, ni CSS-in-JS, ni utilidades, ni preprocesador).
- **BEM** para nomenclatura de componentes (`.card__title`, `.btn--primary`).
- **Design tokens** como variables CSS (`--color-primary`, `--space-4`); los componentes nunca hardcodean valores.
- **`@layer base, tokens, components, utilities`** para cascada predecible.
- Estilos de componente **co-localizados** (scoped en `.astro`); los estilos compartidos de la app se centralizan.
- Estilos compartidos entre **≥2 apps** se extraen a `packages/ui` (criterio de la checklist de arquitectura).
- **Razón**: control total, theming dinámico trivial, 0 build overhead, cacheable.

## Theming por paletas

- El negocio elige su identidad visual entre **paletas predefinidas**; la elección (`businesses.palette_id`) es dato del negocio y vive en la DB.
- Los valores de color de cada paleta son **design tokens en el código**, nunca en la DB ni hardcodeados en componentes.
- El shell aplica la paleta elegida **en runtime** (mismo fetch en vivo del negocio que el catálogo, §13): `data-palette` en `<html>` redefine los tokens; los componentes solo consumen `var(--color-*)`. Cambiar de paleta se refleja sin rebuild.
- Las paletas se diseñan una vez con **contraste accesible**; no se permiten colores libres por negocio.

## x-site

Los sitios personalizados siguen las mismas prácticas CSS que los genéricos (BEM, tokens, `@layer`), pero **no tienen theming por paletas**: todo su estilo es específico del negocio y está a cargo del desarrollador.

## Accesibilidad (mínimo)

- Nivel objetivo: **mínimo manual** (sin compromiso formal WCAG AA por ahora): teclado completo, foco visible (`:focus-visible`), `alt` en imágenes (el `alt` de producto = su nombre), labels en formularios y semántica HTML correcta (`<button>`/`<a>`, jerarquía de headings).
- Alcance: **tienda + admin**.
- El contraste de paletas ya está comprometido arriba (contraste accesible).
- Verificación: **manual, a cargo del desarrollador**, en cada feature; la skill `web-design-guidelines` sirve como checklist.

---

# 15. Panel administrativo

El panel está orientado específicamente a las necesidades del negocio.

Las operaciones iniciales son principalmente CRUD:

## Productos

- listar
- crear
- editar
- borrar
- activar/desactivar
- marcar disponible/no disponible
- seleccionar categoría

## Categorías

- listar
- crear
- editar
- borrar
- activar/desactivar
- marcar disponible/no disponible
- agregar producto

## Variantes

- listar
- crear
- editar
- borrar
- activar/desactivar
- marcar disponible/no disponible
- establecer precio
- configurar unidad/tamaño

## Promociones

- listar
- crear
- editar
- borrar
- activar/desactivar
- marcar disponible/no disponible
- agregar variante
- configurar días de la semana

---

# 16. Validaciones

Las validaciones se realizan en diferentes niveles.

## En interfaz:
Validaciones de campos para UX

## En DB:
Proteger integridad de datos, restricciones de tipo, etc.

```
Frontend
   ↓
buena experiencia de usuario

Base de datos
   ↓
integridad y seguridad
```

**Ninguna validación es exclusiva del frontend, toda validación está garantizada por el backend.**

---

# 17. Identificadores públicos

El dominio de cada tienda identifica el tenant en el frontend: cada negocio vive en un sitio independiente, construido mediante build por tenant con `PUBLIC_BUSINESS_SLUG` (§13).

```
pizzeriamaria.com
hamburgueseria-juan.com
```

Cada negocio conserva además un `slug` legible en la DB como identificador público (admin, APIs, referencias).

No es utilizado como mecanismo de seguridad.

La autorización sigue dependiendo de Auth + RLS (§6).

---

# 18. Imágenes

Las imágenes de productos se almacenan en Supabase Storage, en el plan gratuito. No se prevé migrar a un plan de pago.

## Almacenamiento y tenencia

- Un único bucket almacena las imágenes de todos los negocios.
- La tenencia de cada archivo se deriva de su ruta: la carpeta raíz es el `business_id` del negocio. Ningún archivo existe fuera de la carpeta de un negocio.
- La base de datos guarda la referencia como **ruta relativa**, no como URL.
- Cada producto referencia una sola imagen (sin galería por ahora); las carpetas son `{business_id}/products/`, `{business_id}/variants/` y `{business_id}/logos/`.
- Cada variante puede referenciar su propia imagen; si no la tiene, la tienda muestra la imagen de su producto (herencia con override).
- Cada negocio tiene un logo propio (`{business_id}/logos/`).

## Seguridad

- La lectura es pública: el catálogo es público por diseño (§13) y las imágenes siguen la misma visibilidad.
- La escritura (subir, reemplazar, borrar) está restringida a los miembros del negocio dueño de la carpeta, mediante RLS sobre Storage. La interfaz no es la frontera de seguridad (§6).

## Optimización

- No se utilizan transformaciones de imagen on-the-fly (requieren plan de pago; no se prevé pagarlas).
- La optimización ocurre **en el momento de la subida**, en el cliente: redimensionado y compresión antes de guardar.
- Formatos admitidos: JPEG, PNG, WebP (HEIC queda fuera por ahora).
- Objetivo: minimizar almacenamiento, transferencia, tiempos de carga y costes de Supabase.

## Borrado

- Al reemplazar o eliminar la imagen de un producto, el archivo se borra en el mismo flujo: primero se actualiza/elimina la referencia en la base y luego el archivo. Ante un fallo a mitad de flujo, se prefiere dejar un archivo huérfano antes que un producto con imagen rota.
- Al eliminar un negocio se elimina también su carpeta de imágenes completa.
- Las imágenes sin referencia en la base (huérfanas por subidas abandonadas o fallos parciales) se eliminan de forma periódica y automática, una vez superada una antigüedad mínima que evita borrar subidas en curso.

---

# 19. Arquitectura

```
                         ┌───────────────────┐
                         │     SUPABASE      │
                         │                   │
                         │ PostgreSQL        │
                         │ Auth              │
                         │ RLS               │
                         │ Storage           │
                         └─────────┬─────────┘
                    ┌──────────────┴──────────────┐
                    ▼                             ▼
          ADMIN CENTRAL (1)                TIENDAS (N)
          1 app, 1 dominio                mismo código fuente,
          RLS aísla por negocio           1 build por negocio
          CRUD catálogo                   (PUBLIC_BUSINESS_SLUG)
                                          shell + catálogo en vivo
                                          desde el navegador (§13)

                    │                    + SITIOS PERSONALIZADOS (x-site, §20):
                    │                      trabajo a medida, build y dominio propios
                    │                             │
                 Negocio                       Cliente
                                                  │
                                          Carrito → WhatsApp → Negocio
```

*El renderizado de la tienda es SSG shell + catálogo en vivo desde el navegador (§13, ADR 0001). El estado de implementación del build por tenant se detalla en §25.*

---

# 20. Modelo de negocio

## Producto

- La plataforma ofrece **dos productos**:
  - **Tienda genérica** (storefront multi-tenant): producto de la plataforma, **gratuito para el negocio**; el operador la crea, la opera y la mantiene.
  - **Sitio personalizado** (x-site): trabajo **a medida**; el diseño y el desarrollo son un servicio que se cobra.
- El operador de la plataforma gestiona los negocios (onboarding, datos, dominios); no existe autoservicio.

## Planes de suscripción

- **No existen planes ni tiers de suscripción.** Todos los negocios comparten el mismo alcance del producto.
- No se prevé implementar planes: su costo de implementación y mantenimiento no se justifica en esta etapa.

## Dominios

- Cada tienda genérica tiene su **dominio propio** (pizzeriamaria.com).
- El dominio lo **gestiona y costea el operador** (la operación es de la plataforma; el costo puede trasladarse al negocio según el acuerdo).
- Los sitios personalizados (x-site) también tienen **dominio propio**, gestionado por el operador por defecto (ADR 0004).

## Infraestructura (límite global)

- La plataforma corre sobre **Supabase en plan gratuito**; no se prevé migrar a un plan de pago.
- Los límites del plan (**500 MB de base**, **5 GB de egress**, **1 GB de storage**) son **globales y compartidos** por todos los negocios.
- Política de **uso razonable**: la plataforma optimiza el uso (imágenes comprimidas en el cliente, §18) y mantiene los límites globales bajo control; **no se imponen cuotas duras por negocio**.
- **Escalera de umbrales** (global, % del límite): normal < 60%; observar 60–79%; actuar 80–89% (GC de huérfanos, re-compresión, avisar al tenant más pesado); emergencia ≥ 90% (**avisar y optimizar**, sin pausar altas ni subidas).
- **Revisión semanal manual** de egress, storage y tamaño de base (el de base es límite duro: read-only al superar 500 MB). Procedimiento: `ops/README.md` (§ "Salud de límites").
- Si el uso global se acerca a los límites, se ajustan las políticas de optimización y limpieza antes que migrar de plan.

---

# 21. Entorno y despliegue

- Los sitios (storefront, admin, x-site) son **builds estáticos (SSG)**, portables a cualquier static host.
- **Un build por tienda**: cada negocio se genera con `PUBLIC_BUSINESS_SLUG` (§13) y se publica en su dominio propio (§17, §20).
- El despliegue de cada tienda se hace con un **pipeline o script del operador** que genera el build y lo publica en el dominio correspondiente.
- **Un solo ambiente de producción**; el desarrollo corre local contra el proyecto Supabase remoto.
- **Hosting: Cloudflare Pages** — 1 proyecto por tienda (storefront), 1 proyecto para el admin y 1 proyecto por cliente x-site; deploy por script local vía wrangler (ADR 0004).

---

# 22. Respaldo y recuperación

- La plataforma corre en plan gratuito de Supabase: **no dispone de backups automáticos accesibles** (los backups diarios y el PITR son de planes de pago).
- El respaldo es **responsabilidad del operador**: exportación periódica de la base (`supabase db dump`) con copia **fuera del proveedor**.
- Los **objetos de Storage no están incluidos en respaldos de base de datos** (la DB solo guarda su metadata); su respaldo, o el riesgo aceptado de pérdida, queda a criterio del operador.
- **Sin PITR** (coherente con la decisión de no migrar a un plan de pago, §20); la pérdida máxima depende de la frecuencia de exportación.
- Riesgo aceptado: si no se exporta periódicamente, la base y las imágenes pueden perderse.

---

# 23. Privacidad de datos

- La plataforma almacena **solo datos del negocio**: catálogo, membresías, datos de contacto del negocio e imágenes.
- **No almacena datos de clientes finales**: no hay sesiones de clientes (§7) ni pedidos (§12); el carrito es local y el pedido viaja por WhatsApp entre el cliente y el negocio.
- El tratamiento de datos de los consumidores ocurre **fuera de la plataforma** (WhatsApp, entre cliente y negocio); la plataforma no interviene.
- El operador trata datos personales de los **usuarios administrativos** (miembros de negocios) a través de Supabase Auth.

---

# 24. Decisiones centrales

Las decisiones de arquitectura se desarrollan en detalle como ADRs (`docs/adr/`); el README conserva el estado actual.

1. **Astro** es la tecnología principal de la aplicación.
2. **Supabase/PostgreSQL** es el backend y la fuente de verdad.
3. Hay **varios negocios dentro de una única base de datos**.
4. El aislamiento entre negocios se realiza mediante **RLS**.
5. **Supabase Auth** gestiona la identidad de los usuarios administrativos.
6. La relación usuario-negocio se gestiona mediante una entidad de pertenencia.
7. El catálogo es multi-negocio desde el diseño.
8. El panel administrativo es único y central (una sola app Astro); RLS aísla los datos de cada negocio.
9. **React no es un requisito**; se incorporará sólo si una interfaz concreta lo justifica.
10. No se implementa una API propia.
11. El carrito es temporal y estará en el cliente.
12. Los pedidos no se almacenan.
13. WhatsApp es el canal de cierre de la operación.
14. No se implementa una pasarela de pagos.
15. Las promociones agrupan variantes con cantidades y días opcionales, y tienen su propio precio.
16. Se prioriza desactivar u ocultar antes que borrar; el borrado es físico, irreversible y validado por la base de datos.
17. Las validaciones de negocio importantes deben estar respaldadas por la base de datos.
18. Las relaciones entre entidades deben impedir referencias entre negocios diferentes.
19. Backend y admin únicos; tienda independiente por negocio (mismo código, build por tenant con `PUBLIC_BUSINESS_SLUG`) que genera el shell estático y sirve el catálogo en vivo desde el navegador (§13).
20. No existe borrado lógico (soft-delete): los estados activo/disponible controlan visibilidad y venta, y el borrado físico es irreversible.
21. Las imágenes se almacenan en Supabase Storage (plan gratuito); la tenencia se deriva de la ruta por `business_id` y la escritura se controla con RLS sobre Storage (§18).
22. No se usan transformaciones de imagen on-the-fly; la optimización ocurre en el cliente al subir (§18).
23. El borrado de imágenes es síncrono al reemplazar/eliminar (referencia primero, archivo después) y se complementa con limpieza periódica de huérfanos (§18).
24. Las variantes heredan la imagen del producto salvo que tengan la suya propia; el negocio tiene logo (§18).
25. El theming del negocio se resuelve por **paletas predefinidas aplicadas en runtime**: la DB guarda solo la elección (`businesses.palette_id`); los valores son tokens en el código. No se permiten colores libres por negocio (§14).
26. Los estilos usan **CSS nativo con BEM y design tokens**; sin frameworks de estilos (Tailwind, CSS-in-JS) ni preprocesadores (§14).
27. La tienda genérica es gratuita y la opera la plataforma; el trabajo a medida (x-site) se cobra como servicio (§20).
28. No existen planes ni tiers de suscripción; los límites de infraestructura son globales (plan gratuito) con política de uso razonable por negocio (§20).
29. Los dominios de las tiendas los gestiona y costea el operador (§20).
30. Los sitios son builds estáticos por tenant, desplegados por pipeline/script en su dominio; un solo ambiente de producción; hosting en Cloudflare Pages (ADR 0004, §21).
31. En plan gratuito no hay backups automáticos de Supabase ni PITR; el respaldo (base + Storage) es responsabilidad del operador, con exportación periódica fuera del proveedor (§22).
32. La plataforma no almacena datos de clientes finales; solo datos del negocio y de sus usuarios administrativos (§23).

---

# 25. Por definir y estado de implementación

## Por definir (**POR DEFINIR**)

Temas necesarios aún no decididos. Convención: cada punto queda marcado con `**POR DEFINIR**` hasta que exista decisión; cuando se defina, se documenta como ADR en `docs/adr/`, se retira la marca de esta lista y el README refleja el estado actual.

Actualmente hay un tema por definir:

- **¿Se elimina por completo la funcionalidad de sitios genéricos?** Mientras se resuelve, la producción de sitios genéricos está suspendida (ADR 0007).

Los demás temas están resueltos (roles: ADR 0003; hosting: ADR 0004; login del admin: ADR 0005; testing: esta sección; accesibilidad: §14; uso razonable: §20; analytics: **fuera de alcance por ahora**, se evalúa cuando haya tráfico real; observabilidad: health de sitios y DB vía `ops/README.md`).

## Estado de implementación

**Hecho**

- Migración inicial: esquema completo + RLS + Storage + GC de huérfanos + `delete_business` (§8, §18).
- Bootstrap de desarrollo vía `ops provision` (`cliente-demo` + usuario `demo@pedidos.tests`); el catálogo de prueba se carga desde el panel admin.
- CLI `ops` para gestión de tenants (provision, miembros, reset de password, setup-vault).
- Login del admin (email + password, ADR 0005): página `/login`, logout, recuperación de contraseña y guard client-side.
- Panel admin: CRUD de categorías, productos, variantes y promociones (§15), más datos del negocio (nombre, WhatsApp, Instagram, logo).
- Subida y optimización de imágenes en el panel (admin) — cableada en la Fase 1 del admin (login + wiring).
- Storefront: shell por tenant (negocio y paleta resueltos en runtime por `PUBLIC_BUSINESS_SLUG`), catálogo en vivo, detalle de producto, carrito (`localStorage`) y envío por WhatsApp (§12, §13, §14; ADR 0006).
- SEO base del storefront: título/descripción, `robots.txt` y sitemap (dominio placeholder `pedidos-app`, a definir por tenant).

**Pendiente**

- Suite de tests de RLS (pgTAP) vía script local contra una branch de Supabase — decisión de testing: mínimo (solo RLS por ahora; la lógica del carrito/WhatsApp se testea al implementarse).
- Revisión semanal de límites de uso razonable (procedimiento en `ops/README.md` §8); sin script automático aún.
- Revisión manual de accesibilidad (nivel mínimo) en cada feature de tienda y admin (decisión: §14).

**Suspendido (ADR 0007)**

- Producción y desarrollo del sitio genérico: no se generan/despliegan nuevos storefronts genéricos ni se invierte en ese producto mientras se evalúa su eliminación completa. El backend multi-tenant, `ops` y el admin central no se ven afectados.
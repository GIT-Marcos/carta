# Decisiones de arquitectura — Plataforma de catálogo para negocios gastronómicos.

# 1. Objetivo del proyecto

Plataforma web para negocios gastronómicos: publicar y administrar un catálogo. El cliente final consulta qué y a cuánto vende el negocio.

Como agregado secundario las siguientes features:
- Carrito con CTA para envío por whatsapp.
- QR del catálogo del negocio desde admin: página "QR del catálogo" con QR y descargas SVG/PNG a partir de `businesses.site_url` (§17).
- Descarga de menú completo en formato PDF desde admin.

El sistema **no es un sistema de pedidos ni de pagos**: no almacena pedidos ni interviene en la operación posterior al mensaje.

# 2. Principios

- Fuente de verdad: PostgreSQL (Supabase).
- Cero confianza en el frontend.
- El carrito vive en el navegador y no es información persistente.

# 3. Stack tecnológico

- Astro 7 (SSG) + TypeScript, Node ≥ 22.12.0.
- Supabase (PostgreSQL, Auth, Storage, RLS).
- Se usa la API backend de Supabase (PostgREST).
- Estilos en §14.

# 4. Arquitectura multi-negocio

Multi-tenant dentro de una única base PostgreSQL: cada negocio es una entidad de la misma base (no un proyecto Supabase por negocio).

# 5. Aislamiento de datos entre negocios

Los datos de distintos negocios nunca se mezclan, y el aislamiento no depende del frontend. Toda entidad cuelga directa o indirectamente de un `business_id`; las relaciones respetan el límite del negocio. El mecanismo (FK compuestas + RLS) se detalla en §8.

# 6. Seguridad

Row Level Security es la capa principal: un usuario autenticado solo accede a lo que compete a su negocio; el frontend no es una frontera de seguridad (§5). Least privilege:

- El rol `anon` solo accede a columnas públicas de `businesses` (`id`, `name`, `slug`, `whatsapp`, `instagram`, `logo_path`) y nunca escribe.
- La autorización interna (membresía + gate de `panel_access_enabled`) vive en el schema `private`, no expuesto al API; las policies la invocan (`private.can_manage`, `private.is_member`).
- No hay jobs en la base: la limpieza de imágenes huérfanas es una corrida manual del CLI `ops` (§18; procedimiento en `ops/README.md`).

# 7. Quiénes usan el sistema

- **Miembros**: personas del negocio (1-3 estimados), gestionados con Supabase Auth y una entidad de membresía usuario-negocio. Cada usuario pertenece a un solo negocio (constraint único sobre `business_memberships.user_id`); para moverlo, quitarlo del negocio anterior y agregarlo al nuevo con `ops` (procedimiento en `ops/README.md` §5). Todos los miembros tienen los mismos permisos (ADR 0002).
- **Clientes finales**: sin registro; solo acceden al sitio público y cierran por WhatsApp.

Separación: un backend compartido, un panel central y un sitio a medida por negocio (1 app y 1 dominio), todos sobre el mismo modelo de datos.

# 8. Modelo de datos (resumido)

El esquema completo vive en `supabase/migrations/` (fuente de verdad); esta sección resume las decisiones de diseño.

- `business_hours` guarda intervalos semanales de atención por negocio (una fila = un turno; 0=domingo…6=sábado; `closes_at < opens_at` cruza medianoche; día sin filas = cerrado; negocio sin filas = sin horarios publicados); es informativo, sin timezone ni feriados.

# 9. Catálogo

El modelo separa el **producto** (sin precio; un plato es un ejemplo) de la **presentación** (forma vendible, con precio). Un producto sin presentaciones no es vendible y no se muestra. Categorías opcionales. Comidas y bebidas son la misma entidad.

- **Grupos de opciones** por producto: `min_select` (0 opcional, ≥1 obligatorio) y `max_select` (`null` sin límite); opciones con `price_delta` (0/±) e `is_default`. No se reutilizan ni se anidan. El carrito calcula `presentación + Σ price_delta` (§12). Decisión: ADR 0009.
- **Etiquetas** predefinidas `dietary_tags` y `allergens` (etiquetas en el sitio, §13). La lista vive en `packages/core/src/tags.ts` y en el check de la migración. Además de mostrarse en las tarjetas, alimentan la **búsqueda y los filtros del sitio** (§13): las dietas se **incluyen** (AND) y los alérgenos se **excluyen**. Sin “puede contener” ni filtrado por componentes (mejora separada).
- **Orden**: `categories.sort_order` por negocio y `products.sort_order` por categoría (`category_id` nulo = "Sin categoría"). Ascendente, sin unique; lo mantiene el panel con flechas vía RPC (`reorder_category`, `reorder_product`) y los ítems nuevos van al final. Orden denso (0..N-1): el hueco queda hasta el próximo movimiento. Al borrar una categoría, su catálogo pasa a "Sin categoría" ordenado alfabéticamente como bloque final (`normalize_product_order`; descarta el orden manual de ese scope).
- **Visibilidad derivada:** borrar una categoría oculta o mover un producto a una categoría activa puede volver a publicar productos y promociones sin editar cada promoción.

# 10. Promociones

En la práctica, una **promoción de precio fijo**: entidad propia con nombre, precio independiente de la suma de sus partes y composición de presentaciones específicas con cantidad; opcionalmente restringida a días de la semana (convención `JS Date.getDay()`: 0=domingo…6=sábado; `{}` = todos los días). Solo presentaciones del mismo negocio. `days[]` es la única programación: no hay fechas, horas ni zonas horarias.

El **precio de referencia** es `Σ quantity × presentation.price` (la misma fórmula alimenta panel y sitio, `promotionReferencePrice` en core); el panel fija el precio libremente y el sitio muestra `Antes $Y · Ahora $Z` cuando la referencia es mayor a 0, sin bloquear ni advertir si el precio de la promoción es mayor.

La promoción solo se **publica** si todos sus componentes son visibles (presentación, producto y categoría activos; categoría nula permitida). Un componente visible pero no disponible se muestra como `No disponible: Producto — Presentación` y la promoción no se vende.

# 11. Estados de catálogo, disponibilidad y borrado

- **Activa / visible** (`is_active`): visibilidad. Lo no visible solo lo ve el negocio; RLS anon solo expone lo activo (con cadena de visibilidad por categoría, §13).
- **Disponible / no disponible** (`is_available`): vendibilidad. Lo no disponible sigue visible con aviso. La RLS no filtra por disponibilidad; la interpreta el sitio (§13). Que un producto sin presentaciones activas no se muestre es regla del frontend.
- **Promociones:** los items son visibles solo si la promoción está activa, tiene al menos un item y todas sus presentaciones/productos/categorías están activos (categoría nula permitida); `is_available` no filtra RLS. Una promoción con un componente inactivo no se publica, pero el panel la sigue viendo y puede corregirla. Una promoción activa sin items no se publica y la DB impide activarla (trigger diferido y `save_promotion`).
- Los grupos de opciones y sus opciones son la excepción: solo `is_active`.

**Borrado**: físico, definitivo e irreversible, garantizado por la DB. Categoría: conserva sus productos (sin categoría). Producto: arrastra presentaciones; no se puede borrar si una presentación está en una promoción. Promoción: arrastra sus items. Imagen: §18.

**Visibilidad derivada**: borrar una categoría oculta o mover un producto a una categoría activa puede volver a publicar sus productos activos y las promociones que los incluyen, sin editar cada promoción. El panel lo avisa al borrar una categoría con productos visibles y junto al selector de categoría del producto.

# 12. Pedidos y carrito

No se almacenan pedidos. Flujo: catálogo → carrito → mensaje generado → WhatsApp → negocio. Sin pasarela ni gestión de pagos. El carrito (referencias a producto/presentación/cantidad) es temporal y del navegador; el catálogo de Supabase es la referencia vigente de precios.

# 13. Renderizado de los sitios: SSG + catálogo en vivo

> **Estado: planeado.** Hoy existen el admin central y `demo-site`; esta sección describe la arquitectura objetivo.

Cada sitio a medida es un build estático: el build produce el **shell** (HTML/CSS, branding, metadata, SEO base) y el **catálogo no se congela**: se consulta en **runtime desde el navegador** contra Supabase con la publishable key, scopeado por `business_id`. La RLS anon es la frontera de visibilidad; la disponibilidad la interpreta el sitio (§11). Los cambios del panel se reflejan al instante. Los grupos de opciones se renderizan con validación min/max en el cliente (§9).

Los horarios (`business_hours`) también se leen en runtime desde el navegador con la publishable key y RLS, y se muestran en el footer; un fallo de esa query no impide el catálogo.

En el catálogo, `@carta/ui` monta dentro de `#catalog` una barra de búsqueda (con “Limpiar” y chips de criterios activos) y un diálogo de filtros; el contrato DOM del sitio no cambia. El filtrado es **client-side sobre el snapshot** ya cargado (0 requests extra): búsqueda por tokens, sin distinguir acentos ni mayúsculas, sobre nombre de producto o categoría; coincidir con una categoría mantiene la sección completa. Las dietas **incluyen** (todas las seleccionadas) y los alérgenos **excluyen** si el producto declara cualquiera de los seleccionados (“filtra hacia ocultar”); el diálogo incluye un aviso de que las declaraciones son del negocio. Con cualquier criterio activo las promociones se ocultan (no tienen etiquetas) y vuelven al limpiar. Los filtros son efímeros: se resetean al recargar (sin URL ni localStorage).

El negocio se identifica con `businessSlug` horneado en el build (`src/data/site.ts`, ADR 0006). No hay copias del catálogo que sincronizar: sitio y admin leen/escriben la misma fuente.

# 14. Estilos

CSS nativo (sin frameworks, CSS-in-JS ni preprocesadores), BEM (`.card__title`, `.btn--primary`), design tokens como variables CSS (`--color-*`, `--space-*`, sin valores hardcodeados) y `@layer base, tokens, components, utilities`. Estilos de componente scoped en `.astro`; lo compartido entre ≥2 apps se extrae a `packages/ui`. Razón: control total, theming simple, 0 build overhead.

**Layout de storefront (todos los menúes)**: la geometría del catálogo es plataforma, no identidad del sitio — el ancho del container es un token derivado (`--catalog-max`, de `--catalog-columns` × `--catalog-card-min` + gaps/paddings, en `packages/ui/tokens.css`), la grilla es intrínseca (`auto-fill, minmax(var(--catalog-card-min), 1fr)`) y el texto está limitado por medida (`65ch`). Los `site-<slug>` aportan identidad visual a medida (colores, fuentes, markup; ADR 0007) pero **no redefinen `.catalog` ni `.grid` ni hardcodean anchos**: reutilizan los tokens o amplían las palancas. Alineado con el trade-off del ADR 0007 (coherencia por convención documentada, sin scaffold).

**Accesibilidad (mínimo)**: teclado completo, foco visible, `alt`, labels y semántica correcta; verificación manual en cada feature (skill `web-design-guidelines`). Sin WCAG AA formal por ahora.

Identidad visual vigente: [DESIGN.md](../DESIGN.md) ("carta impresa", aplicada solo como override del demo-site).

# 15. Panel

CRUD orientado al negocio: productos, categorías, presentaciones y promociones (listar, crear, editar, borrar, activar/desactivar, disponibilidad, precios, días).

La sección “Negocio” incluye un editor semanal de horarios: 7 días en orden lunes–domingo, varios turnos por día y copia de un día a otros cuando el día no tiene errores. El botón se oculta sin turnos y se deshabilita con turnos con errores (incompletos, repetidos o superpuestos), con un hint visible que lo explica; el gate de copiado valida el día, no la semana. Un día sin turnos es cerrado y se muestra con un estado no interactivo; la validación en cliente detecta turnos incompletos y superposiciones, y el guardado es transaccional vía save_business_hours con aviso de cambios sin guardar.

En promociones, el selector de presentaciones se agrupa por producto con label `Producto — Presentación · precio` y estado (`(inactiva)`, `(no disponible)`, `(producto inactivo)`, `(producto no disponible)`); el título del grupo suma `(categoría oculta)` / `(categoría no disponible)` cuando corresponde y no bloquea la selección; las presentaciones inactivas ya seleccionadas siguen visibles y editables. El formulario muestra `Suma de partes: $X` de forma informativa (misma fórmula que el sitio) y no bloquea ni advierte por el precio. Una promoción activa sin items no se guarda, y las presentaciones repetidas se agregan en una sola fila con la cantidad sumada. Si falla la carga inicial de items o presentaciones, el modal no se abre y la composición existente queda intacta.

Identidad visual del panel: [apps/admin/DESIGN.md](../apps/admin/DESIGN.md) (registro profesional neutro; sin identidad de negocio).

# 16. Validaciones

Frontend para UX; DB para integridad y seguridad. **Ninguna validación es exclusiva del frontend**: toda validación está garantizada por el backend.

# 17. Identificadores públicos

Cada negocio vive en un sitio propio con su dominio (`pizzeriamaria.com`); además conserva un `slug` legible en la DB (admin, APIs). No es un mecanismo de seguridad. Los sitios viven en `apps/site-<slug>`, creados manualmente desde `demo-site` (ADR 0007). La URL pública del sitio se persiste en `businesses.site_url` (columna nullable con check `https://`); la fija únicamente el operador con `ops update-business --site-url` y alimenta el QR del catálogo del panel; no es dato de deploy ni de los sitios.

# 18. Imágenes

Supabase Storage (plan gratuito), bucket único, tenencia derivada de la ruta (`{business_id}/products|logos/`); la DB guarda la **ruta relativa** de la variante `full`. Un producto tiene dos variantes: `full` (máx. 1280 px, ≤ 200 KB; su ruta es la que guarda la DB) y `card` (640×480, ≤ 60 KB; ruta derivada `...-card.<ext>`). Las presentaciones no tienen imagen propia. El logo es una sola imagen de máx. 512 px y ≤ 100 KB.

- **Uso**: tarjetas y promociones piden la `card`; el detalle y el logo usan la `full`. Si un producto legacy no tiene `card`, la tarjeta cae a la `full` y, si tampoco carga, al placeholder.
- **Seguridad**: lectura pública (el catálogo es público, §13); escritura restringida a miembros del negocio por RLS sobre Storage.
- **Optimización**: sin transformaciones on-the-fly (requieren plan pago); redimensionado y compresión **en el cliente al subir**, generando la `card` desde el original. JPEG, PNG, WebP.
- **Borrado**: referencia primero, archivo después (se prefiere huérfano antes que imagen rota); reemplazar o quitar una imagen borra la `full` y la `card`, y la limpieza periódica **manual** de huérfanos con `ops gc-images` cubre ambas (dry-run por defecto; ≥ 48 h de antigüedad; §20).

# 19. Arquitectura

```
                     ┌───────────────────┐
                     │     SUPABASE      │
                     │ PostgreSQL · Auth │
                     │ RLS · Storage     │
                     └─────────┬─────────┘
               ┌───────────────┴───────────────┐
               ▼                               ▼
     ADMIN CENTRAL (1)                SITIOS A MEDIDA (N)
     1 app, 1 dominio                 1 app y 1 dominio por negocio
     CRUD catálogo                    shell + catálogo en vivo (§13)

                  Negocio                    Cliente
                                                  │
                                       Carrito → WhatsApp → Negocio
```

# 20. Modelo de negocio

- **Servicio**: sitios a medida (diseño y desarrollo como servicio). El operador gestiona los negocios; no hay autoservicio.
- **Suscripción**: no existen planes ni tiers. El acceso al panel se cobra aparte como servicio recurrente (plazo negociado, mínimo 6 meses; medio de pago acordado). Sin cobro automático: `businesses.panel_access_until` es un recordatorio; `ops list --panel-due` incluye el negocio desde el día de vencimiento y el corte lo ejecuta el operador con `ops suspend-panel`. Al suspender, el panel no se monta y muestra un aviso con WhatsApp y email de soporte; el sitio público no se afecta.
- **Dominios**: gestionados y costeados por el operador.
- **Infraestructura**: Supabase free tier sin migrar a pago; límites **globales** (500 MB DB, 5 GB cached + 5 GB uncached de egress (independientes), 1 GB storage) con política de uso razonable y escalera de umbrales (<60 % normal; 60–79 observar; 80–89 actuar; ≥90 avisar y optimizar). Revisión mensual manual (`ops/README.md`).

# 21. Entorno y despliegue

Builds estáticos (SSG) portables; deploy local del operador (`npm run deploy -- <target>`; `scripts/deploy.mjs` + `deploy.config.mjs`): build + Direct Upload a Cloudflare Pages, sin CI. **Un solo ambiente de producción**; el desarrollo corre contra el Supabase remoto. `demo-site` es un sitio de pruebas y demostración, no de negocio. `apps/landing` es la landing comercial pública de RapiCarta (proyecto Pages `rapicarta`, dominio `rapicarta.pages.dev`): estática, sin datos; no es un sitio de negocio ni lee datos.

# 22. Respaldo y recuperación

Free tier: sin backups automáticos ni PITR. Respaldo manual **mensual** con `npm run ops -- backup --out <dir>` (data-only de `public` + `users.json` + `manifest.json`); no incluye imágenes/Storage, schema ni passwords/metadata de Auth. Copia fuera del repo/proveedor; RPO 30 días. Restore en `ops/README.md §2`.

# 23. Privacidad de datos

La plataforma almacena solo datos del negocio (catálogo, membresías, contacto, imágenes) y de sus miembros. **No almacena datos de clientes finales**: no hay sesiones de clientes finales (§7) ni pedidos (§12). La relación con consumidores ocurre fuera de la plataforma (WhatsApp).

# 24. Decisiones centrales

1. **Astro** como tecnología principal.
2. **Supabase/PostgreSQL** como backend y fuente de verdad.
3. **Multi-negocio** en una única base; aislamiento por **RLS**.
4. **Supabase Auth** para miembros; membresía usuario-negocio; un solo rol (ADR 0002).
5. **Panel central único**; sitios públicos multi-negocio desde el diseño.
6. **Sin API propia**; el cliente Supabase se usa directo desde Astro.
7. **React no es requisito**; solo si una UI lo justifica.
8. **Carrito temporal en el cliente; pedidos no almacenados; cierre por WhatsApp; sin pagos.**
9. **Promociones** como entidad con precio propio, presentaciones con cantidad y días opcionales.
10. **Sin soft-delete**: activo/disponible controlan visibilidad y venta; el borrado es físico, irreversible y validado por la DB.
11. **Validaciones de negocio respaldadas por la DB**; relaciones que impiden referencias entre negocios.
12. **Imágenes** en Storage con tenencia por ruta `business_id`, RLS de escritura, optimización al subir en dos variantes `card`/`full` (convención `-card`; detalle y logo en `full`, tarjetas y promociones en `card`), borrado referencia-primero y limpieza de huérfanos.
13. **CSS nativo + BEM + tokens**; sin frameworks de estilos.
14. **Sitios a medida** como servicio; sin planes/tiers; acceso al panel cobrado aparte; dominios del operador.
15. **Builds estáticos** desplegados por script a Cloudflare Pages; un solo ambiente (§21).
16. **Sin backups automáticos en free**; respaldo manual del operador (§22).
17. **Sin datos de clientes finales**; solo datos del negocio y sus usuarios (§23).
18. **Grupos de opciones y etiquetas** (ADR 0009): la presentación aporta el precio base; las opciones lo ajustan.
19. **Licencia MIT** para todo el monorepo; el contenido publicado es del negocio (ADR 0010).

# 25. Pendiente

**Pendiente**: sitios a medida (`apps/site-<slug>`) y su deploy por dominio (el patrón ya está probado en `demo-site`); revisión manual de accesibilidad en cada feature.

La suite pgTAP (`supabase/tests/database/`, 8 archivos / 141 tests) se ejecutó con éxito el 2026-12-10 sobre el stack local (procedimiento en `ops/README.md §11`; ritual `db reset` + `npm run test:db` al cambiar esquema o policies).

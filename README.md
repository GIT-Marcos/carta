Decisiones de arquitectura — Plataforma de pedidos y catálogo.

# 1. Objetivo del proyecto

Plataforma web para negocios gastronómicos: publicar y administrar un catálogo y facilitar pedidos por WhatsApp. El cliente final consulta el catálogo, arma un carrito y envía el pedido al negocio por WhatsApp. El negocio administra el catálogo desde un panel. Se gestionan sesiones de negocio; no de clientes.

El sistema **no es un sistema de pedidos ni de pagos**: no almacena pedidos ni interviene en la operación posterior al mensaje.

# 2. Principios

La información persistente vive en PostgreSQL (Supabase) y es la fuente de verdad; el frontend no lo es. El carrito vive en el navegador y no es información persistente.

# 3. Stack tecnológico

Astro 7 (SSG) + TypeScript, Node ≥ 22.12.0. Supabase (PostgreSQL, Auth, Storage, RLS). No se implementa una API backend propia. Estilos en §14.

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

- **Usuarios administradores**: personas del negocio (1-3 estimados), gestionados con Supabase Auth y una entidad de membresía usuario-negocio. Hoy un negocio por usuario; la multi-membresía queda abierta. Todos los miembros tienen los mismos permisos (ADR 0002).
- **Clientes**: sin registro; solo acceden al sitio público y cierran por WhatsApp.

Separación: un backend compartido, un panel central y un sitio a medida por cliente (1 app y 1 dominio), todos sobre el mismo modelo de datos.

# 8. Modelo de datos (resumido)

El esquema completo vive en `supabase/migrations/` (fuente de verdad); esta sección resume las decisiones de diseño.

- **Entidades**: `businesses` (tenant, `slug` público), `business_memberships`, `categories`, `products` (sin precio), `variants` (precio; `unit` ∈ unidad/kg/lt), `option_groups` (min/max), `options` (`price_delta`, `is_default`), `promotions` (precio propio, `days`), `promotion_items` (variante + cantidad).
- **Aislamiento (§5)**: `unique(id, business_id)` + **FK compuestas** para que las referencias nunca crucen de negocio.
- **Estados y borrado (§11)**: `is_active` e `is_available` con check `is_active or not is_available` (excepción: grupos y opciones solo `is_active`). Borrado físico: `cascade` (variantes, opciones, items), `set null` (categoría) y `restrict` (variante en una promoción).

# 9. Catálogo

El modelo separa el **producto** (el plato, sin precio) de la **variante** (unidad vendible, con precio, tamaño y unidad). Un producto sin variantes no es vendible y no se muestra. Categorías opcionales. Comidas y bebidas son la misma entidad.

- **Grupos de opciones** por plato: `min_select` (0 opcional, ≥1 obligatorio) y `max_select` (`null` sin límite); opciones con `price_delta` (0/±) e `is_default`. No se reutilizan ni se anidan. El carrito calcula `variante + Σ price_delta` (§12). Decisión: ADR 0009.
- **Etiquetas** predefinidas `dietary_tags` y `allergens` (badges en el sitio, §13). La lista vive en `packages/core/src/tags.ts` y en el check de la migración.

# 10. Promociones

Entidad propia con precio independiente de la suma de sus partes, compuesta por variantes específicas con cantidad, y opcionalmente restringida a días de la semana (convención `JS Date.getDay()`: 0=domingo…6=sábado; `{}` = todos los días). Solo variantes del mismo negocio.

# 11. Estados de catálogo, disponibilidad y borrado

- **Activo / inactivo** (`is_active`): visibilidad. Lo inactivo solo lo ve el negocio; RLS anon solo expone lo activo (con cadena de visibilidad por categoría, §13).
- **Disponible / no disponible** (`is_available`): vendibilidad. Lo no disponible sigue visible con aviso. La RLS no filtra por disponibilidad; la interpreta el sitio (§13). Que un producto sin variantes activas no se muestre es regla del frontend.
- Los grupos de opciones y sus opciones son la excepción: solo `is_active`.

**Borrado**: físico, definitivo e irreversible, garantizado por la DB. Categoría: conserva sus productos (sin categoría). Producto: arrastra variantes; no se puede borrar si una variante está en una promoción. Promoción: arrastra sus items. Imagen: §18.

# 12. Pedidos y carrito

No se almacenan pedidos. Flujo: catálogo → carrito → mensaje generado → WhatsApp → negocio. Sin pasarela ni gestión de pagos. El carrito (referencias a producto/variante/cantidad) es temporal y del navegador; el catálogo de Supabase es la referencia vigente de precios.

# 13. Renderizado de los sitios: SSG + catálogo en vivo

> **Estado: planeado.** Hoy existen el admin central y `demo-site`; esta sección describe la arquitectura objetivo.

Cada sitio a medida es un build estático: el build produce el **shell** (HTML/CSS, branding, metadata, SEO base) y el **catálogo no se congela**: se consulta en **runtime desde el navegador** contra Supabase con la publishable key, scopeado por `business_id`. La RLS anon es la frontera de visibilidad; la disponibilidad la interpreta el sitio (§11). Los cambios del panel se reflejan al instante. Los grupos de opciones se renderizan con validación min/max en el cliente (§9).

El tenant se identifica con `businessSlug` horneado en el build (`src/data/site.ts`, ADR 0006). No hay copias del catálogo que sincronizar: sitio y admin leen/escriben la misma fuente.

# 14. Estilos

CSS nativo (sin frameworks, CSS-in-JS ni preprocesadores), BEM (`.card__title`, `.btn--primary`), design tokens como variables CSS (`--color-*`, `--space-*`, sin valores hardcodeados) y `@layer base, tokens, components, utilities`. Estilos de componente scoped en `.astro`; lo compartido entre ≥2 apps se extrae a `packages/ui`. Razón: control total, theming simple, 0 build overhead.

**Accesibilidad (mínimo)**: teclado completo, foco visible, `alt`, labels y semántica correcta; verificación manual en cada feature (skill `web-design-guidelines`). Sin WCAG AA formal por ahora.

# 15. Panel administrativo

CRUD orientado al negocio: productos, categorías, variantes y promociones (listar, crear, editar, borrar, activar/desactivar, disponibilidad, precios, unidades, días).

# 16. Validaciones

Frontend para UX; DB para integridad y seguridad. **Ninguna validación es exclusiva del frontend**: toda validación está garantizada por el backend.

# 17. Identificadores públicos

Cada negocio vive en un sitio propio con su dominio (`pizzeriamaria.com`); además conserva un `slug` legible en la DB (admin, APIs). No es un mecanismo de seguridad. Los sitios viven en `apps/site-<slug>`, creados manualmente desde `demo-site` (ADR 0007).

# 18. Imágenes

Supabase Storage (plan gratuito), bucket único, tenencia derivada de la ruta (`{business_id}/products|variants|logos/`); la DB guarda la **ruta relativa**. Un producto tiene una imagen; la variante hereda la del producto salvo override.

- **Seguridad**: lectura pública (el catálogo es público, §13); escritura restringida a miembros del negocio por RLS sobre Storage.
- **Optimización**: sin transformaciones on-the-fly (requieren plan pago); redimensionado y compresión **en el cliente al subir**. JPEG, PNG, WebP.
- **Borrado**: referencia primero, archivo después (se prefiere huérfano antes que imagen rota); limpieza periódica **manual** de huérfanos con `ops gc-images` (dry-run por defecto; ≥ 48 h de antigüedad; §20).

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
     1 app, 1 dominio                 1 app y 1 dominio por cliente
     CRUD catálogo                    shell + catálogo en vivo (§13)

                  Negocio                    Cliente
                                                  │
                                       Carrito → WhatsApp → Negocio
```

# 20. Modelo de negocio

- **Producto**: sitios a medida (diseño y desarrollo como servicio). El operador gestiona los negocios; no hay autoservicio.
- **Suscripción**: no existen planes ni tiers. El acceso al panel se cobra aparte como servicio recurrente (plazo negociado, mínimo 6 meses; medio de pago acordado). Sin cobro automático: `businesses.panel_access_until` + revisión manual (`ops`); el corte es manual.
- **Dominios**: gestionados y costeados por el operador.
- **Infraestructura**: Supabase free tier sin migrar a pago; límites **globales** (500 MB DB, 5 GB egress, 1 GB storage) con política de uso razonable y escalera de umbrales (<60 % normal; 60–79 observar; 80–89 actuar; ≥90 avisar y optimizar). Revisión mensual manual (`ops/README.md`).

# 21. Entorno y despliegue

Builds estáticos (SSG) portables; deploy local del operador (`npm run deploy -- <target>`; `scripts/deploy.mjs` + `deploy.config.mjs`): build + Direct Upload a Cloudflare Pages, sin CI. **Un solo ambiente de producción**; el desarrollo corre contra el Supabase remoto. `demo-site` es un sitio de pruebas y demostración, no de cliente.

# 22. Respaldo y recuperación

Free tier: sin backups automáticos ni PITR. Respaldo a cargo del operador: exportación **mensual** (`supabase db dump`) con copia fuera del proveedor. Storage no está incluido en el dump (riesgo aceptado). Pérdida máxima = desde la última exportación.

# 23. Privacidad de datos

La plataforma almacena solo datos del negocio (catálogo, membresías, contacto, imágenes) y de sus usuarios administrativos. **No almacena datos de clientes finales**: no hay sesiones de clientes (§7) ni pedidos (§12). La relación con consumidores ocurre fuera de la plataforma (WhatsApp).

# 24. Decisiones centrales

1. **Astro** como tecnología principal.
2. **Supabase/PostgreSQL** como backend y fuente de verdad.
3. **Multi-negocio** en una única base; aislamiento por **RLS**.
4. **Supabase Auth** para usuarios administrativos; membresía usuario-negocio; un solo rol (ADR 0002).
5. **Panel central único**; sitios públicos multi-negocio desde el diseño.
6. **Sin API propia**; el cliente Supabase se usa directo desde Astro.
7. **React no es requisito**; solo si una UI lo justifica.
8. **Carrito temporal en el cliente; pedidos no almacenados; cierre por WhatsApp; sin pagos.**
9. **Promociones** como entidad con precio propio, variantes con cantidad y días opcionales.
10. **Sin soft-delete**: activo/disponible controlan visibilidad y venta; el borrado es físico, irreversible y validado por la DB.
11. **Validaciones de negocio respaldadas por la DB**; relaciones que impiden referencias entre negocios.
12. **Imágenes** en Storage con tenencia por ruta `business_id`, RLS de escritura, optimización al subir, borrado referencia-primero y limpieza de huérfanos.
13. **CSS nativo + BEM + tokens**; sin frameworks de estilos.
14. **Sitios a medida** como servicio; sin planes/tiers; acceso al panel cobrado aparte; dominios del operador.
15. **Builds estáticos** desplegados por script a Cloudflare Pages; un solo ambiente (§21).
16. **Sin backups automáticos en free**; respaldo manual del operador (§22).
17. **Sin datos de clientes finales**; solo datos del negocio y sus usuarios (§23).
18. **Grupos de opciones y etiquetas** (ADR 0009): la variante aporta el precio base; las opciones lo ajustan.

# 25. Por definir y estado de implementación

## Por definir

No hay temas abiertos. Decisiones vigentes: roles (ADR 0002), hosting (ADR 0003), login (ADR 0004), testing (mínimo: pgTAP de RLS), accesibilidad (§14), uso razonable (§20), sitios de cliente (ADR 0007), analytics (**fuera de alcance por ahora**), observabilidad (salud vía `ops/README.md`).

## Estado de implementación

**Hecho**: migración inicial completa (esquema + RLS + Storage + `delete_business`); bootstrap dev con `ops provision`; CLI `ops` de tenants; login del admin (ADR 0004); panel admin (CRUD + datos del negocio + imágenes); cobro del panel (`panel_access_*` + gate RLS + corte manual); carta personalizable (ADR 0009); `demo-site` (shell SSG + catálogo en vivo + carrito + WhatsApp); operación continua mensual (`ops/README.md`).

**Pendiente**: sitios a medida (`apps/site-<slug>`) y su deploy por dominio (el patrón ya está probado en `demo-site`); ejecución de la suite pgTAP (requiere RAM para Docker); revisión manual de accesibilidad en cada feature.

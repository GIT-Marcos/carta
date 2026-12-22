# Identidad visual — panel admin

Registro profesional neutro. Panel central multi-negocio: la neutralidad es
obligatoria; nunca adopta la identidad de un negocio (sin serif editorial,
sin paleta vino/terracota).

## 1. Paleta

Neutros zinc + un acento azul (tokens en `src/styles/tokens.css`):

| Nombre | Valor | Uso (token) |
|---|---|---|
| Fondo | `#f4f4f5` | `--color-bg` |
| Superficie | `#ffffff` | `--color-surface` |
| Texto | `#18181b` | `--color-text` |
| Texto muted | `#52525b` | `--color-text-muted` |
| Borde | `#d4d4d8` | `--color-border` |
| Borde fuerte (divisor de grupo) | `#a1a1aa` | `--color-border-strong` |
| Hover de fila/card | `#d4d4d8` | `--color-row-hover` |
| Header (banda oscura) | `#18181b` | `--color-header-bg` |
| Header (texto atenuado) | `#a1a1aa` | `--color-header-muted` |
| Primario | `#2563eb` | `--color-primary` |
| Primario hover | `#1d4ed8` | `--color-primary-hover` |
| Texto sobre primario | `#ffffff` | `--color-primary-text` |
| Peligro | `#dc2626` | `--color-danger` (+hover `#b91c1c`) |
| Foco | `#2563eb` | `--color-focus` |
| Overlay | `rgb(0 0 0 / 0.4)` | `--color-overlay` |

Pares soft/strong de badges con contrastes medidos (no regressar ≥4.5:1):
success `#dcfce7`/`#166534` (~6.5:1), warning `#fef3c7`/`#92400e` (~6.4:1),
danger `#fee2e2`/`#b91c1c` (~5.3:1), draft muted-sobre-bg (~7.1:1),
info `#dbeafe`/`#1e40af` (~8.5:1, sistema de mensajes `.message`).

## 2. Tipos y roles

- Sans de sistema (`--font-sans: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`).
- Escala: `--font-size-sm 0.875rem`, `--font-size-md 1rem`,
  `--font-size-lg 1.25rem`, `--font-size-xl 1.5rem`.
- Mono solo para comandos (`--font-mono: ui-monospace, Consolas, monospace`;
  se usa en `.qr__cmd`).
- Tabular-nums en celdas numéricas (`.table__cell--numeric`).

## 3. Densidad y patrones

- Tap-target `--tap-target 2.75rem` (coarse pointers).
- Tablas con `sticky` `thead`, row-menu por JS anclado (`.row-menu`),
  column-hint por popover nativo (`.column-hint__legend`), cards en
  `@container (max-width: 40rem)`.
- Modal `.modal` con `overscroll-behavior: contain`.
- Títulos con `text-wrap: balance` (`.header__title`, `.section__title`,
  `.modal__title`).
- `.hint` canónico (texto secundario chico; ver §5 P1-c).
- Empty-state compuesto (título + mensaje + acción; ver §5 P2).

## 4. Anti-patrones

- Serif editorial o paleta de negocio (vino/terracota) en el admin.
- Re-tema con marca de plataforma (sidebar con branding, escala refinada). Excepción acotada: login, restablecer contraseña y la 404 pública (ver §7).
- Frameworks de estilos o fuentes remotas en runtime.
- Tocar RLS, esquema, comportamiento, validaciones o datos.
- Extraer un "design system" a packages (YAGNI: <2 consumidores).
- Gold-plating imperceptible o que retrase funcionalidad.

## 5. Lista cerrada de pulido

Aplicar = implementar exactamente esto, nada más:

- **P0** — canon §1–3 ya aplicado.
- **P1-a** — `--shadow-pop` en `.modal`, `.row-menu__list`,
  `.column-hint__legend`.
- **P1-b** — `--font-size-xl` en `.header__title`.
- **P1-c** — `.hint` canónico (reemplaza `hours__hint`, `toolbar__hint`,
  `qr__hint`, `hours__copy-hint`).
- **P1-d** — `--font-mono` en `.qr__cmd`.
- **P1-e** — `.modal { overscroll-behavior: contain }`.
- **P1-f** — `text-wrap: balance` en `.header__title`, `.section__title`,
  `.modal__title`.
- **P2** — empty-state compuesto extendiendo `emptyState()` (BEM
  `.empty-state__title` / `.empty-state__message`, sin lógica).
- **Excepción — editor de producto:** se permite reorganizar y dar jerarquía
  visual a las secciones de Producto, Presentaciones y Opciones en la página
  existente (`.product-view`), con estilos responsive acotados a ese editor.
  No habilita cambios de flujo ni amplía el pulido visual del resto del panel.

## 6. Formularios

- Sección de formulario: `.business` (grid de una columna,
  `gap: var(--space-6)`, `max-width: 60rem`); header, cards y barras comparten
  columna y el gap reemplaza el margen de las cards.
- Grilla: `.form-grid` (2 columnas `minmax(0, 1fr)`, `column-gap: --space-6`,
  `row-gap: --space-4`); colapsa a 1 columna a ≤60 rem (el tope de `.business`,
  no la bisagra del sidebar); `.field--full` para Nombre, Dirección, check y
  Logo.
- Dentro de `.form-grid`, `.field`/`.checkbox-field` no llevan margen: el
  ritmo lo da el `row-gap`.
- Guía de formato: tercer parámetro opcional de `labeledField`/`labeledBlock`;
  se renderiza como `.hint` entre label y control, con `aria-describedby` =
  `${control.id}-hint`; una frase corta, sin links ni negritas. En
  `image-field` la asociación se replica al input de archivo (el host no es
  focusable).
- `.save-bar` fuera de la grilla, con el `message('success')`
  (`role="status"`) después del botón y `.save-bar .message { margin: 0 }`.
- Preview del logo del negocio ≤8 rem (`image-field[entity='business']
  .editor__preview`); las fotos de producto conservan 16/12 rem.
- Campos que habilitan otro campo: el deshabilitado se ve inerte (`disabled`)
  sin mover el layout y conserva su valor en el payload (caso: costo de envío).

## 7. Auth — excepción de marca de plataforma

Login, restablecimiento de contraseña y la 404 pública son la única superficie
con identidad RapiCarta: banda superior tinta `#18181b` (`--color-header-bg`) de
56px con icono de 32px, “RapiCarta” (16px/600) y “Panel de administración” (14px,
`--color-header-muted`); debajo, canvas neutro y tarjeta clara de 400px. La 404
es pública, sin sesión: usa el mismo shell con tarjeta de acceso (“404”
decorativo en mono, título, CTA “Ir al panel” y ayuda “Ver ayuda” → `/ayuda`).
El CTA primario es full-width y ≥44px; el toggle de contraseña es un target de
44px con `aria-pressed`. Dentro de `.auth`, `--color-primary` y `--color-focus`
se redefinen a `--color-brand` (`#1856eb`); fuera de `.auth`, el panel conserva
`--color-primary #2563eb`. Sin glow, gradientes, imágenes de fondo ni tagline.
La marca no se extiende a sidebar, header ni secciones internas.

El texto de ayuda del footer (`.auth__support`) sale del prop opcional `support`
de `AuthLayout`: “¿Problemas para entrar?” por defecto en login/reset y “¿No
encontrás lo que buscás?” en la 404.

## 8. Jerarquía de módulos

Un módulo primario por pantalla (caja `.card`) y secundarios sin caja.
Convención (clases en `src/styles/components/ui.css`):

- **Header de módulo canónico** — `.module__header`: fila flex con
  `space-between` (título + acción opcional). Primario en caja: divisor
  interno (`.card .module__header`) con `.module__title` (lg). Secundario sin
  caja: `.module--secondary` (divisor superior) + `.module__subtitle` (md/600).
  Nota: `module--secondary` se usa como modificador standalone (sin bloque
  `.module` base); decisión registrada, no deuda.
- **El ícono es identidad de SECCIÓN, no de módulo:** el header de sección
  (`section__header` → `section__title-group`) lleva ícono lg (20px, regla
  `.section__header .section__title-group > .icon`) junto al h2 xl
  (`.section__title`). Los headers de módulo no llevan ícono.
- **Wayfinding:** la sección se identifica desde el contenido con el nav
  colapsado (ícono + título xl); el ítem activo del nav se refuerza con peso
  600 además del color (`.nav__item--active`).
- **Tabla dentro de la caja primaria:** sticky thead en la superficie de la
  caja (`.card .table thead th`), no en el canvas.
- **Mobile:** `.module__header` conserva el `flex-wrap` del header de sección
  en el media query del viewport (paridad con el patrón que reemplaza).

Asignación primario/secundario por pantalla:

| Pantalla | Primario | Secundarios / sub-bloques | Cajas retenidas y por qué |
|---|---|---|---|
| Categorías | la lista (count + tabla) en caja | — | — |
| Productos | la lista (toolbar + hint + tabla) en caja | — | — |
| Promociones | la lista (count + tabla) en caja | — | — |
| Precios | la lista (toolbar + hint + tabla) en caja | — | — |
| Negocio | 'Datos del negocio' (caja) | 'Horarios de atención' sin caja | — |
| QR | la placa (caja) | grupos laterales (labels `qr__group-label`) | — |
| Cuenta | 'Cambiar contraseña' (caja) | — | — |
| Editor de producto (sub-vista de Productos) | 'Datos del producto' (caja) | 'Foto del producto', 'Presentaciones · precio y formas de venta', 'Opciones · personalización' (subtítulo + divisor) | cards por grupo de opciones: cada grupo es un asunto distinto |

Checklist del squint test (foco difuminado; la mirada aterriza primero en un
único módulo primario):

- Categorías → la lista en caja.
- Productos → la lista en caja (y su sub-vista editor → 'Datos del producto').
- Promociones → la lista en caja.
- Precios → la lista en caja.
- Negocio → 'Datos del negocio' (Horarios queda como bloque secundario).
- QR → la placa.
- Cuenta → 'Cambiar contraseña'.
- Con el nav colapsado (mobile ≤48rem) se puede decir en qué sección se está
  por el contenido: ícono + título xl.

Nota de cierre: convención nueva; no reabre la lista cerrada §5. El editor de
producto sigue bajo su excepción §5: se adapta a la convención, no se
rediseña.

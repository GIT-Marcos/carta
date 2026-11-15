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
- Re-tema con marca de plataforma (sidebar con branding, escala refinada).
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

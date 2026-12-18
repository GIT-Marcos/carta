# RapiCarta editorial — identidad visual de la landing

Dirección de diseño de `apps/landing`: tinta RapiCarta + azul de marca como único acento +
papel cálido, con serif display self-hosted. El objetivo es un ritmo editorial sobrio, sin
tells de plantilla (eyebrows, tarjetas uniformes, pills, sombras difusas).

## Paleta

Los tokens viven en `src/styles/tokens.css` (únicos lugares con hex; los componentes usan tokens).

| Token | Hex | Uso |
|---|---|---|
| `--color-bg` | `#f7f2e8` | Papel, base de secciones claras |
| `--color-surface` | `#efe8da` | Bandas/superficies cálidas |
| `--color-border` | `#d9cfbc` | Filetes suaves |
| `--color-border-strong` | `#c9bca6` | Filetes marcados y leaders |
| `--color-ink` | `#17141a` | Texto/títulos y fondo de secciones oscuras |
| `--color-text` | `#17141a` | Texto de cuerpo |
| `--color-text-muted` | `#57534e` | Texto secundario sobre papel |
| `--color-accent` | `#1856eb` | Azul RapiCarta: CTA primarios, links, foco |
| `--color-accent-hover` | `#1345c4` | Hover del acento |
| `--color-on-accent` | `#ffffff` | Texto sobre azul |
| `--color-focus` | `#1856eb` | Foco visible en fondos claros |
| `--color-on-ink` | `#f7f2e8` | Texto principal sobre tinta |
| `--color-on-ink-muted` | `#cfc7b9` | Texto secundario y filetes sobre tinta |
| `--color-focus-on-ink` | `#9db9ff` | Foco visible en fondos tinta |
| `--color-emphasis` | `#ff477f` | Frambuesa sobre tinta: “carta digital” del H1, “Ahorrás $15.000”/marca de columna de 12 meses y la parte resaltada del H2 de Precio; nunca en botones, links, títulos de sección sobre papel/surface ni fondos |
| `--color-tertiary` | `#a63054` | Frambuesa sobre papel: resaltado (underline) de la parte principal de los H2 sobre papel/surface |

## Tipografía

- **Display:** Newsreader variable latin, self-hosted en
  `public/fonts/newsreader-latin-wght-normal.woff2` (SIL Open Font License 1.1, texto en
  `public/fonts/OFL.txt`, copyright The Newsreader Project Authors). Solo en `h1`, `h2`, `h3` y
  números de pasos; pesos 500–700 (sin 800); fallback `'Iowan Old Style', 'Palatino Linotype',
  Palatino, Georgia, 'Times New Roman', serif`. Itálica self-hosted en
  `public/fonts/newsreader-latin-wght-italic.woff2`, permitida solo en “carta digital” del hero
  (sin otras itálicas), resaltado con `--color-emphasis` (frambuesa).
- **Resaltado de H2:** cada H2 de sección, salvo el de CTA (queda sin resaltado), envuelve su
  parte principal en `<em class="emphasis">`: underline recto de 2px, offset `0.2em`, sin
  itálica; `--color-tertiary` sobre papel/surface y `--color-emphasis` sobre tinta (H2 de
  Precio) vía `.emphasis--on-ink`.
- **Sans del sistema:** cuerpo, botones, labels, precios y UI. Precios con
  `font-variant-numeric: tabular-nums`. Wordmark "RapiCarta" y tagline en sans.
- **Escala:** hero `clamp(2.75rem, 6vw, 4.5rem)` / `line-height: 1.02` /
  `letter-spacing: -0.02em`; `h2` `clamp(2rem, 4vw, 3.25rem)`; `h3` ~1.5rem; cuerpo
  1rem–1.125rem con `line-height: 1.6` y líneas ≤ 65ch; `text-wrap: balance` en títulos y
  `pretty` en párrafos.

## Lenguaje de forma

- Esquinas rectas o radio máximo `2px` (`--radius-sm`); botones rectangulares sin pill.
- Sin `box-shadow` en ningún componente.
- Header sticky sin sombra, con altura `--header-height` (3.5rem mobile / 4.25rem ≥48rem);
  offset de anclas `var(--header-height)` (la sección arranca justo debajo del header, sin hueco).
  En mobile, una fila, tagline oculta y nav con scroll horizontal interno sin scroll de página a
  320.
- Filetes de 1px, doble filete y leaders punteados (`border-bottom: dotted`) en precio y listas.
- Precio en matriz de 3 columnas (Sitio solo, Sitio + 6 meses, Sitio + 12 meses) con doble filete arriba y filetes de 1px entre columnas; la columna de 12 meses destaca “Ahorrás $15.000” y “Equivale a $3.750/mes” con `--color-emphasis`; los importes se publican como precios finales, sin leyendas impositivas.
- Botón volver arriba cuadrado de 44×44, radio 2 px, fijo abajo-izquierda con safe-area; aparece
  tras 1.5 pantallas, scroll suave salvo reduced motion y foco al H1. Regla `[hidden] { display:
  none; }`.
- Sin tarjetas contenedoras con borde + radio + sombra.

## Ritmo de secciones

- Hero sobre tinta → secciones papel/superficie alternadas con banda tinta en Precio → CTA
  final y footer en tinta.
- Secciones en `--space-16` (4rem), `--space-12` (3rem) o `--space-10` (2.5rem) según jerarquía.
- Encabezado→contenido `margin-bottom` ≤2rem (`--space-8`); gaps principales un escalón menos.
- Footer `--space-5` + reserva inferior del back-to-top; tipografía/interlineado/targets de 44 px
  intactos.
- Container `72rem`; composiciones asimétricas y encabezados alineados a la izquierda (sin
  títulos centrados sistemáticamente). Un solo gesto fuerte por sección.

## Reglas del acento azul

- ~5–10 % de la superficie: solo CTA primarios, links, foco visible y marcas funcionales.
- Nunca en fondos grandes, párrafos, títulos ni como texto sobre tinta (usar
  `--color-on-ink` / `--color-on-ink-muted` / `--color-focus-on-ink`).

## Anti-patrones

- Sin eyebrows ni labels sustitutos en mayúsculas.
- Una sola parte resaltada por título de sección, con underline frambuesa sin itálica (el H2 de
  CTA queda sin resaltado); el gesto itálico + wavy queda exclusivo del hero.
- Sin tarjetas uniformes con borde + radio + sombra ni grillas de cards iguales.
- Sin pills, sombras difusas ni gradientes decorativos.
- Sin grises fríos, sin vino ni dorado; frambuesa como acento editorial en el sistema dual:
  `--color-tertiary` (8 H2 sobre papel/surface) y `--color-emphasis` (hero H1, saving y H2 de
  Precio).
- Sin mención visible a analytics/estadísticas.
- JS mínimo permitido solo para back-to-top (sin librerías ni is:inline); sin animaciones de
  librería ni fuentes remotas/CDN/iconos externos.
- Sin nombrar proveedores en el texto visible.

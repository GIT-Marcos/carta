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

## Tipografía

- **Display:** Newsreader variable latin, self-hosted en
  `public/fonts/newsreader-latin-wght-normal.woff2` (SIL Open Font License 1.1, texto en
  `public/fonts/OFL.txt`, copyright The Newsreader Project Authors). Solo en `h1`, `h2`, `h3` y
  números de pasos; pesos 500–700 (sin 800); fallback `'Iowan Old Style', 'Palatino Linotype',
  Palatino, Georgia, 'Times New Roman', serif`. Sin itálica.
- **Sans del sistema:** cuerpo, botones, labels, precios y UI. Precios con
  `font-variant-numeric: tabular-nums`. Wordmark "RapiCarta" y tagline en sans.
- **Escala:** hero `clamp(2.75rem, 6vw, 4.5rem)` / `line-height: 1.02` /
  `letter-spacing: -0.02em`; `h2` `clamp(2rem, 4vw, 3.25rem)`; `h3` ~1.5rem; cuerpo
  1rem–1.125rem con `line-height: 1.6` y líneas ≤ 65ch; `text-wrap: balance` en títulos y
  `pretty` en párrafos.

## Lenguaje de forma

- Esquinas rectas o radio máximo `2px` (`--radius-sm`); botones rectangulares sin pill.
- Sin `box-shadow` en ningún componente.
- Filetes de 1px, doble filete y leaders punteados (`border-bottom: dotted`) en precio y listas.
- Sin tarjetas contenedoras con borde + radio + sombra.

## Ritmo de secciones

- Hero sobre tinta → secciones papel/superficie alternadas con banda tinta en Precio → CTA
  final y footer en tinta.
- Densidad variable: secciones amplias (`--space-20`) vs. bandas compactas (`--space-12`).
- Container `72rem`; composiciones asimétricas y encabezados alineados a la izquierda (sin
  títulos centrados sistemáticamente). Un solo gesto fuerte por sección.

## Reglas del acento azul

- ~5–10 % de la superficie: solo CTA primarios, links, foco visible y marcas funcionales.
- Nunca en fondos grandes, párrafos, títulos ni como texto sobre tinta (usar
  `--color-on-ink` / `--color-on-ink-muted` / `--color-focus-on-ink`).

## Anti-patrones

- Sin eyebrows ni labels sustitutos en mayúsculas.
- Sin palabra resaltada en el H1 (ni color, ni itálica, ni subrayado, ni marcador).
- Sin tarjetas uniformes con borde + radio + sombra ni grillas de cards iguales.
- Sin pills, sombras difusas ni gradientes decorativos.
- Sin grises fríos, sin vino ni dorado.
- Sin mención visible a analytics/estadísticas.
- Sin JS, animaciones de librería ni fuentes remotas/CDN/iconos externos.
- Sin nombrar proveedores en el texto visible.

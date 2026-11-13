# Identidad visual — "carta impresa"

Dirección vigente del storefront, aplicada como **override del demo-site**
(`apps/demo-site/src/styles/carta-impresa.css`). `packages/ui` queda neutro:
la identidad no se impone como default de plataforma (ADR 0007 intacto).

## Paleta

| Nombre | Hex | Uso (token) |
|---|---|---|
| Papel | `#FAF5EC` | Fondo general (`--color-bg`) |
| Pergamino | `#F1E7D3` | Superficies (`--color-surface`) |
| Tinta | `#1C1917` | Texto principal (`--color-text`) |
| Tinta suave | `#57534E` | Texto secundario (`--color-text-muted`; AA sobre Papel) |
| Filete | `#D8C9AE` | Bordes y leaders punteados (`--color-border`) |
| Vino | `#7C2D3E` | Acento: CTA, tab activo, foco (`--color-primary`, `--color-focus`) — **nunca `#D97757`** |
| Vino profundo | `#5C1F2D` | Hover del acento (`--color-primary-hover`) |
| Papel sobre vino | `#FFFFFF` | Texto sobre el acento (`--color-primary-text`; AA sobre Vino) |
| Dorado | `#D4A24E` | Títulos y filete del footer sobre tinta (`--color-gold`; ≈7.5:1 sobre Tinta) — nunca accionable |

El acento es vino/tinta. El terracota `#D97757` está prohibido en valores
aplicados (solo puede mencionarse en esta prohibición).
El dorado vive solo en la banda tinta del footer (títulos y filete); jamás
se usa en CTA, foco, badges ni precios — el único color accionable es el vino.

## Tipografías y roles

- **Display serif con carácter** para títulos y nombres:
  `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Times New Roman", serif`
  (`--font-display`). Se usa en nombre del negocio, títulos de sección
  y nombres de producto. No se usa en precios ni en cuerpos chicos.
- **Sans del sistema** para precios e interfaz:
  `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
  (`--font-sans`). Los precios son protagonistas y van siempre en sans
  con números tabulares.

**Regla de fuentes:** solo pilas del sistema o archivos self-hosted ya
existentes en el repo. Prohibido `<link>` a Google Fonts (o a cualquier
fuente remota) y prohibido `@import` remoto en runtime.

## Concepto de layout

El storefront se comporta como una carta física bien diseñada: papel cálido,
tinta oscura, secciones que se leen como capítulos (título serif con filete,
descripción contenida) y cada renglón nombre–precio unido por una línea de
puntos (leaders) que guía el ojo hasta el precio. Los precios, en sans,
cierran cada renglón alineados al borde. La geometría del catálogo
(`.catalog`, `.grid`, tokens `--catalog-*`) es plataforma y no se toca:
la identidad es solo color, tipografía y tratamientos.

## Principios

1. Papel cálido y tinta oscura: contraste AA en precios y texto, sin grises fríos.
2. Un solo acento (vino) para lo accionable; el resto del color es papel y filete.
3. Leaders punteados en cada renglón nombre–precio, sin truncar precios ni
   ocultar información al lector de pantalla.
4. Secciones como capítulos: jerarquía de carta real, no tarjetas genéricas.
5. Precios protagonistas en sans; el display serif nunca va en precios.
6. Foco visible preservado; teclado, `alt`, labels y semántica intactos.
7. Override vive en el sitio: redefinir tokens + BEM existente, sin editar
   `packages/ui` ni crear markup o clases nuevas salvo BEM del sitio.

## Anti-patrones

- El look genérico de AI: `cream + serif itálica + pills`.
- Terracota (`#D97757`) como acento, en cualquier monitor o estado (incluye hover/focus).
- Display serif en precios o cuerpos chicos (pierde legibilidad y contraste).
- Frameworks de estilos, CSS-in-JS o fuentes remotas en runtime.
- Redefinir `.catalog`/`.grid`, `--catalog-*`, `--header-height`,
  `--tap-target` o anchos desde el override.
- Imponer defaults de identidad en `packages/ui` (plataforma neutra).

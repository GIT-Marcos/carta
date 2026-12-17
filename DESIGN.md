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
| Verde tag | `#15803D` | Señal semántica de chips dietarios: borde + icono (`--color-tag-dietary`; ≈4.1:1 sobre Pergamino) — valor del token "Abierto" de plataforma |
| Ámbar tag | `#B45309` | Señal semántica de chips alérgenos: borde + icono (`--color-tag-allergen`; ≈4.6:1 sobre Papel, ≈3.1:1 sobre el kraft de la vista lista) — valor del acento base de plataforma |

El acento es vino/tinta. El terracota `#D97757` está prohibido en valores
aplicados (solo puede mencionarse en esta prohibición).
El dorado vive solo en la banda tinta del footer (títulos y filete); jamás
se usa en CTA, foco, badges ni precios — el único color accionable es el vino.
Las señales semánticas de los tags (verde dietario / ámbar alérgeno, decisión
B2 2026-12-17) informan riesgo y aptitud; tampoco accionan.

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
2. Un solo acento (vino) para lo accionable; el resto del color es papel y
   filete, más las señales semánticas de tags (verde dietario / ámbar
   alérgeno, B2): informan, no accionan.
3. Leaders punteados en cada renglón nombre–precio, sin truncar precios ni
   ocultar información al lector de pantalla.
4. Secciones como capítulos: jerarquía de carta real, no tarjetas genéricas.
5. Precios protagonistas en sans; el display serif nunca va en precios.
6. Foco visible preservado; teclado, `alt`, labels y semántica intactos.
7. Override vive en el sitio: redefinir tokens + BEM existente, sin editar
   `packages/ui` ni crear markup o clases nuevas salvo BEM del sitio.

## Cards

La anatomía y los copy rules de la card viven en plataforma (`packages/ui`,
ADR 0007 intacto); la identidad solo los viste con el override. La card es
un renglón de carta física: jerarquía fija y precios cerrando al fondo de
la fila.

**Anatomía en orden** (mapeada a clases BEM existentes; imagen, nombre y
foot son obligatorios, el resto opcional):

1. **Imagen** `.card__image` (4/3; placeholder "Sin foto" si no hay foto).
2. **Nombre** `h3.card__name` (display serif); el pill de estado
   `.card__status` va colgado del nombre, en case natural ("No disponible",
   sin mayúsculas de sello).
3. **Descripción** `.card__description--clamp` (clamp 2; la completitud es
   del detalle).
4. **Tags** `.tags`: una sola fila — dietarios, label `.tags__label`
   "Contiene:" (con icono de alerta, aria-hidden) inline entre los grupos y
   alérgenos (orden del DOM); envuelve a segunda línea solo cuando no entra
   (fallback: la información de seguridad nunca se oculta ni trunca).
   Revocado 2026-12-15: la separación por filas entre grupos ("nunca en la
   misma fila") — el label inline delimita igual y la fila única densifica
   card y vista lista. El diálogo de filtros (`.chips`) conserva sus grupos
   en filas: es formulario de selección, no catálogo. Dietarios `.tag` =
   descubrimiento: chip relleno, borde dashed suave, verde
   (`--color-tag-dietary`). Alérgenos `.tag--allergen` = seguridad: outline
   sólido en ámbar (`--color-tag-allergen`), sello `radius-sm`, peso 600.
   Chip completo coloreado por decisión B2 (2026-12-17): el color se agrega
   a las tres señales no-color y no las reemplaza; el label "Contiene:" y su
   icono siguen en tinta, y el diálogo de filtros (`.chips`) no se colorea
   (formulario, no catálogo). Cada chip renderiza un icono
   `aria-hidden` y el label completo (`dietaryTagLabel`/`allergenLabel`)
   permanece en el DOM dentro de `.visually-hidden`: el texto carga la
   semántica (WCAG 1.1.1). El mapeo tag→icono vive en `tagIcons`
   (`packages/ui/src/icons.ts`): 14 iconos Lucide + 6 vendorizados
   (`keto`, `sin_cerdo`, `mani`, `mostaza`, `sesamo`, `apio`) en estilo
   Lucide (grid 24×24, stroke 2, `currentColor`). Tres señales no-color
   (relleno, forma, peso): la distinción no depende del color
   (WCAG 1.4.1). Mismo patrón en la card y en el modal de detalle, con
   un solo "Contiene:" por grupo.
5. **Foot** `.card__foot` pinned (`margin-top:auto`): la lista de
   presentaciones con sus precios vive al fondo de la fila, alineada entre
   cards de alturas distintas; `gap` interno igual al de la card. Sin monto
   titular: el precio vive en cada fila. En promos, el bloque
   `.promotion-items` ("Incluye", siempre visible si hay ítems) va entre
   el cuerpo y el foot.

**Excepciones mobile (≤31rem, umbral de `--catalog-card-min` en
tokens.css):** la imagen de card baja a ratio 3/2 (crop runtime del 4/3
vía `object-fit: cover`; el placeholder "Sin foto" comparte clase y
ratio) y la descripción del producto no se muestra (el wrapper con clamp
interno va `display: none`; sigue en el DOM y en el dialog de detalle).
Desktop conserva 4/3 y la descripción con clamp. Las promos muestran su
descripción en todos los breakpoints (no tienen dialog donde
recuperarla). (brief card esbelta)

**Copy rules** (sobre datos existentes; la estrella de recomendado es la
única excepción: usa el campo `is_recommended`, curación del dueño):

- Sin monto titular ni prefijo ("desde"): el precio de la card vive
  exclusivamente en las filas de presentaciones.
- Lista de presentaciones siempre ascendente por precio (comparador
  numérico; empate conserva el orden por `id`). Las no-disponibles se
  ordenan igual, con su tachado/pill intactos. Single: sin orden que
  aplicar.
- La lista siempre se renderiza: el nombre de la presentación (unidad,
  porción, tamaño) es la información de compra, haya o no elección.
- "Contiene:" es exclusivamente el label de alérgenos; las etiquetas
  dietarias no llevan label.
- Promo con precio de referencia: "Antes" en `<s>`, "Ahora" en
  `strong.card__savings-now`. Sin referencia: precio simple en el foot.
- Badge de días `.card__badge`: con cualquier pill de estado presente se
  omite — tope 2 señales por card, nunca 3 badges.
- Estrella "Recomendado de la casa" (`.card__recommended`): señal de producto
  (solo `products`, nunca promos ni presentaciones), visible solo en el ítem
  vendible. Presupuesto de señales: recomendado y badge de promo caben juntos
  en el catálogo — la estrella en la card de producto, el badge en la de
  promo — y no compiten por el tope; el pill de estado es excluyente con
  ambos, nunca 3 señales por card. En la card de producto: estrella o pill,
  nunca ambas.

**Estados:**

- Single disponible: su presentación con precio en el foot, sin monto
  titular.
- Single no-disponible: pill "No disponible" + card en grises +
  presentación tachada en el foot.
- Multi: lista con cada presentación y su precio; las no-disponibles van
  tachadas (en el demo, con leaders punteados).
- Promo vendible: foot con Antes/Ahora (o precio simple) + badge de días.
- Promo no-vendible: pill(s) de estado en el nombre y card deshabilitada;
  el badge de días se omite (el status textual conserva la señal temporal).

**Rationale `h3`-en-`button`:** la card entera es `button.card` y contiene
`h3.card__name` — pierde validez HTML estricta y se conserva porque
mantiene la jerarquía de headings para el lector de pantalla (orden de
lectura: nombre → precio → opciones). No "arreglar" con spans ni `role`.

**Anti-patrones** (decisiones, no descuidos):

- Quick-add en la card: cambia el modelo card→detalle→WhatsApp. Descartado.
- Badge "Recomendado": exige esquema + CRUD por un adorno. Fuera.
  Revocado 2026-12-01: es señal de venta (curación del dueño, con impacto
  medido en el rubro), no adorno, y el coste real era menor al asumido: el
  CRUD del panel y el render de señales ya existían. Vive como estrella junto
  al nombre (`.card__recommended`), no como badge pill.
- Card pergamino o hover con sombra: nueva capa de fills/elevación; flat
  por sistema.
- Mayúsculas de sello en pills (tell genérico).
- Iconos en títulos de card y subrayado dorado: el dorado no es accionable
  (solo banda del footer) y el único color accionable es el vino.
- Descripciones largas sin clamp.

## Anti-patrones

- El look genérico de AI: `cream + serif itálica + pills`.
- Terracota (`#D97757`) como acento, en cualquier monitor o estado (incluye hover/focus).
- Display serif en precios o cuerpos chicos (pierde legibilidad y contraste).
- Frameworks de estilos, CSS-in-JS o fuentes remotas en runtime.
- Redefinir `.catalog`/`.grid`, `--catalog-*`, `--header-height`,
  `--tap-target` o anchos desde el override.
- Imponer defaults de identidad en `packages/ui` (plataforma neutra).

# Storefront: flujo de compra (catálogo → carrito → WhatsApp) — Estado: borrador

## Objetivo

La tienda pública consulta el catálogo en vivo desde el navegador (§13), el cliente selecciona variantes, arma el carrito en su navegador y envía el pedido por WhatsApp. Sin sesión de cliente, sin pedidos almacenados (§12).

## Alcance

### Incluye

- **IA del storefront**:
  - Página única con secciones por categoría (ordenadas por `priority`), navegación por chips/anclas.
  - Promociones: sección propia destacada arriba del catálogo.
  - Detalle de producto: **bottom sheet** (móvil) / **modal centrado** (desktop) — un solo componente adaptable (`max-height: 90dvh` + `overflow-y: auto`) que crece a pantalla completa con muchas variantes. Cards multi-variante muestran **"desde $X"** (precio de la variante más barata).
  - Carrito: **drawer lateral** + contador en el header.
  - Link de Instagram en el footer (dato opcional).
  - Idioma **español**, formato **es-AR** (`$12.500`, sin decimales).
- Flujo de compra completo (sección Flujo).
- Formato del mensaje de WhatsApp (sección Formato del mensaje).
- Estados de carga/error del catálogo en vivo: indicador simple + mensaje de error, **sin retry** (el retry queda anotado como mejora futura).

### No incluye (explícito)

- Búsqueda en la tienda.
- Páginas dedicadas por producto (ADR 0001: sin SEO por producto).
- Precios ni total en el mensaje de WhatsApp.
- Pasarela de pago ni gestión de pagos (§12).
- Almacenamiento de pedidos en DB (§12).
- Sesión de clientes (§7).

## Flujo

### Catálogo en vivo (§13)

- Fetch anon contra Supabase filtrando por `business_id`.
- RLS anon expone solo lo **activo**; la disponibilidad (`is_available`) la interpreta el cliente ("no disponible por ahora").
- Producto sin variantes activas no se muestra (regla de frontend, §11).
- Estados de UI: indicador simple mientras carga; mensaje de error si falla la conexión (sin retry).

### Selección de variante

- Tap en la card abre el detalle (bottom sheet en móvil / modal centrado en desktop; mismo componente, crece con el contenido).
- Selección de variante por chips/radio (tamaño o unidad), stepper de cantidad, botón "Agregar al carrito".
- Promociones: fuera de los días válidos (§10) se muestra como **no agregable hoy**.

### Carrito (drawer lateral)

- Items: producto + variante + cantidad + precio (**visual**).
- Total visual; editar cantidad; vaciar carrito.
- Persistencia en `localStorage`/`sessionStorage`; el carrito **no es fuente de verdad del precio** (§12).

### WhatsApp

- Generación del mensaje + apertura vía `wa.me/<número>?text=<urlencoded>`.
- Si `businesses.whatsapp` es `null`: CTA de envío oculto/deshabilitado con aviso.

## Formato del mensaje

```
Hola {nombre del negocio} 👋
2 × Hamburguesa Grande (unidad)
1 × Papas fritas (unidad)
1 × Ñoquis (kg)
```

- Solo items + cantidad; **sin precios ni total**.
- Unidades en el texto: `(unidad)`, `(kg)`, `(lt)`.
- El total y los precios son **solo visuales en el drawer** del carrito.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| URL larga de WhatsApp con muchos items (límite práctico ~2048 chars) | Acotar el mensaje / validar límite en implementación |
| Negocio sin WhatsApp configurado (`whatsapp` nullable) | CTA oculto/deshabilitado con aviso |
| Promoción restringida por día | No agregable hoy, con indicador |
| Catálogo caído (Supabase) | Indicador de error (sin retry por decisión; retry = mejora futura) |

## Validación

- Prueba manual con el negocio demo provisionado con `ops` (catálogo cargado desde el panel admin): catálogo completo, variantes multi-unidad, una promoción con días, un producto no disponible, y casos con WhatsApp configurado y sin configurar.
- Verificar el mensaje generado (URL-decodificado) y que el drawer refleja el total visual.
- Verificación manual de accesibilidad mínima (§14) usando la skill `web-design-guidelines` como checklist.
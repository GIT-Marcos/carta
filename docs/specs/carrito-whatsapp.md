# Carrito + envío por WhatsApp - Estado: borrador

## Objetivo

Permitir que el cliente final arme un pedido en el sitio público a partir del catálogo en vivo y lo envíe al negocio por WhatsApp, sin persistir pedidos ni gestionar pagos.

## Alcance

Incluye:

- Carrito client-side (`localStorage`) con referencias a producto/variante y cantidad.
- Cálculo del total y resumen del pedido a partir del catálogo vigente.
- Generación del mensaje y apertura de WhatsApp (`wa.me`).
- Reglas de día de las promociones y de disponibilidad en el flujo de agregado.

NO incluye:

- Pagos o pasarela de pago.
- Cuentas/sesiones de cliente.
- Persistencia de pedidos en la base.
- Checkout, envío o direcciones.
- Backend propio (se usa Supabase + WhatsApp).

## Flujo

1. El build hornea `businessSlug` (ADR 0006); el navegador resuelve el negocio y carga el catálogo activo scopeado por `business_id`.
2. El cliente agrega variantes o promociones; el carrito guarda **solo referencias** (producto, variante, cantidad), nunca precios.
3. Al mostrar/confirmar se releen del catálogo los precios y la disponibilidad vigentes; una promoción fuera de sus días no puede agregarse (§10).
4. Se arma el mensaje con `buildWhatsAppMessage` (core) y se abre `whatsappUrl(business.whatsapp, mensaje)`.
5. Si el negocio no tiene WhatsApp configurado, el CTA de envío no se muestra.

## Riesgos

- Precios desactualizados si se confiara en el carrito → el carrito no guarda precios; se releen del catálogo.
- Variante o promoción desactivada entre el agregado y el envío → revalidar al confirmar y avisar.
- Negocio sin `whatsapp` → ocultar el CTA (el pedido no puede cerrarse).
- Manipulación del almacenamiento local → el carrito no es fuente de verdad (§12); solo UX.
- Imagen ausente → herencia producto→variante; placeholder si no hay ninguna.
- Pedido largo → formato legible en el mensaje; sin límite de negocio.

## Validación

- Los cambios del admin (precio, estado, disponibilidad, WhatsApp) se reflejan sin rebuild.
- Producto/categoría inactivos no aparecen; no disponible se muestra con aviso y no se agrega.
- Promoción fuera de sus días no se puede agregar.
- El enlace `wa.me` abre con el mensaje correcto (negocio y líneas del pedido).
- El total coincide con los precios vigentes del catálogo.
- Accesibilidad mínima del flujo (teclado, foco, labels, semántica).

---
estado: aceptado
fecha: 2026-10-08
---

# Cobro del acceso al panel: servicio recurrente negociado

## Contexto

El modelo de negocio (§20) vende **sitios a medida**, y el README declara "no existen planes ni tiers de suscripción". Pero el panel administrativo (donde el negocio edita su catálogo) es un servicio **continuo** que corre sobre infraestructura compartida, no un entregable de una sola vez. Se necesita una forma de cobrarlo que no introduzca tiers ni autoservicio, y que respete el plan gratuito de Supabase (un único backend multi-tenant, §4).

## Decisión

- El **sitio** es un pago único (trabajo a medida, §20).
- El **acceso al panel** se cobra **aparte**, como servicio recurrente. El **plazo lo negocia el operador** con el negocio (mínimo 6 meses) y el **medio de pago se acuerda con el cliente**; la automatización de cobro **no está prevista** todavía.
- La fecha de próximo cobro se guarda en `businesses.panel_access_until` (`date`, nullable) y se fija/actualiza con un comando `ops`.
- Un job `pg_cron` **semanal** revisa los negocios con la fecha pasada y envía **un email al operador** (vía Maileroo, con `pg_net`) para que contacte al negocio. Avisa **una sola vez por vencimiento** (`panel_reminder_sent_at`, que se resetea al fijar una nueva fecha).
- El acceso **no se corta automáticamente**: lo suspende el operador con `ops suspend-panel` (y lo reactiva con `resume-panel`).
- El corte se hace cumplir por **RLS** (`businesses.panel_access_enabled`), no por la UI (§6): las policies de **escritura** del catálogo, del negocio y de Storage exigen el flag. El flag no está en el `grant update` del tenant: solo lo togglea el operador.

## Consecuencias

- Positivas:
  - Ingreso recurrente sin planes/tiers ni autoservicio: un solo precio, negociado.
  - El corte vive en la base (RLS), no en el frontend (§6); el operador mantiene el control manual.
  - El sitio público nunca se cae por falta de pago: queda con la última carta (§13).
  - Aviso sin costo adicional (Maileroo gratis; Vault para secretos).
- Negativas / trade-offs:
  - Cobro y conciliación son **manuales** (factura/transferencia + `ops`); no hay cobro automático.
  - La lógica de aviso depende de que el proyecto Supabase no esté pausado (plan gratuito) → requiere el keep-alive externo.
  - Añade estado de negocio (`panel_access_*`) y un job más a mantener.

## Alternativas consideradas

- **Tiers de suscripción**: viola §20 (sin planes/tiers); descartado.
- **Corte automático del acceso**: rígido y propenso a errores de cobro; se prefiere decisión manual del operador.
- **Pasarela de pago embebida / cobro automático**: contradice §12/§20 (el sistema no gestiona pagos) y agrega complejidad que el volumen no justifica; diferido.
- **Resend como proveedor de email**: su plan gratis, sin dominio, solo permite enviar al propio email; Maileroo ya cuenta con dominio provisto → se elige Maileroo.
- **Cortar el acceso borrando la membresía**: pierde el usuario del negocio; se prefiere un flag que conserva la cuenta y bloquea la gestión.

# Brief — Vencimiento del acceso al panel: corte manual y aviso al usuario

**Fecha:** 2026-10-26  
**Riesgo:** multi-archivo (admin + ops + docs), sin RLS ni cambios de esquema.  
**Estado:** decisión tomada por el desarrollador: **corte manual**.

## 1. Problema / objetivo

El acceso al panel se cobra por períodos (ej. 12 meses). Por decisión del desarrollador, el corte sigue siendo **manual**: el operador ejecuta `ops suspend-panel` cuando corresponde. La fecha `businesses.panel_access_until` existe solo como recordatorio; no bloquea nada por sí sola.

La revisión encontró tres fallas en el proceso manual:

1. `ops list --panel-due` no incluye el negocio **el día del vencimiento** (usa `< today`), por lo que el operador puede detectarlo un día tarde.
2. El front solo muestra el aviso cuando `panel_access_enabled = false`; si el operador suspende antes de la fecha, el mensaje afirma falsamente “El plazo venció el `<fecha futura>`”.
3. El aviso no ofrece WhatsApp ni email: dice “Contactá al operador”. Además, la documentación dice que el panel queda “en modo consulta”, pero el front lo oculta y RLS bloquea la lectura del catálogo.

**Objetivo:** que el corte manual sea confiable (detección el día exacto) y que, al suspender, el usuario vea un aviso correcto con canales de contacto para renovar.

## 2. Boundary — qué NO incluye

- **No** se agrega corte automático por fecha en DB/RLS, ni cron, ni job, ni email/WhatsApp automático.
- **No** se modifica el esquema ni la migración; `panel_access_until` y `panel_access_enabled` quedan como están y RLS sigue usando solo `panel_access_enabled`.
- **No** se agrega aviso previo, banner ni cuenta regresiva antes de la suspensión.
- **No** se implementa renovación ni pago dentro del panel.
- **No** se toca el sitio público, login, auth ni Storage.
- **No** se rediseña el panel.

## 3. Alternativas consideradas

- **Corte automático en RLS por fecha:** descartado por el desarrollador; prefiere control manual. Trade-off asumido: si el operador no ejecuta `suspend-panel`, el usuario sigue entrando.
- **Corte automático con días de gracia:** descartado; agrega una regla de negocio y estado no pedidos.
- **Bloqueo solo en el front por fecha:** descartado; el front no es frontera de seguridad (README §6) y sería un corte automático encubierto.
- **Dejar el mensaje actual:** descartado; miente en suspensiones anticipadas y no da canales de contacto.
- **Corte manual + corrección del aviso y de la detección:** elegido.

## 4. Decisión

1. **Corte manual.** La autorización sigue dependiendo solo de `panel_access_enabled`; la fecha no se agrega a `private.can_manage`.
2. **Detección del vencimiento.** `ops list --panel-due` incluye el negocio desde el día de `panel_access_until` (comparación `<=` con la fecha local). La etiqueta muestra “vence hoy” ese día y “vencido” después.
3. **Aviso al suspender.** Con `panel_access_enabled = false`, el front no monta el panel y muestra:
   - si `panel_access_until` es hoy o pasado: “El acceso al panel está suspendido. El plazo venció el `DD/MM/AAAA`.”;
   - si es futuro o `null`: “El acceso al panel está suspendido.” (sin afirmar vencimiento);
   - en ambos casos: links a **WhatsApp** y **email** de soporte, con mensaje/asunto prellenado.
4. **Contactos.** WhatsApp y email del operador en `apps/admin/src/data/support.ts` (dato estático, un solo consumidor). El WhatsApp se arma reutilizando `whatsappUrl` de `@pedidos/core`; el email usa `mailto:`. Los valores concretos los provee el desarrollador al implementar; no se inventan.
5. **Documentación.** `ops/README.md` y `README.md` describen el flujo manual y el aviso; se corrige la frase “el panel queda en modo consulta”.

## 5. Anti-goals — qué haría esto un fracaso aunque funcione

- Que el front afirme un vencimiento futuro.
- Que `--panel-due` omita el día exacto y el operador corte tarde.
- Links vacíos, rotos o sin destinatario.
- Introducir un gate automático por fecha sin una nueva decisión explícita.
- Dejar documentación que sugiera corte automático o “modo consulta”.

## 6. Restricciones

- Un solo ambiente, free tier, un solo desarrollador; sin cron ni servicios de email.
- El admin es estático: los contactos se hornean en build; cambiarlos requiere redeploy.
- Sin dependencias nuevas. Reutilizar `whatsappUrl` de `@pedidos/core`.
- `panel_access_until` es fecha de vencimiento/cobro: el negocio está “due” desde ese día. El front compara fechas calendario locales (`YYYY-MM-DD`) solo para el texto; no bloquea.
- No se toca la migración. Cualquier cambio de DB queda fuera de alcance.

## 7. Criterios de aceptación

1. `ops list --panel-due` incluye un negocio con `panel_access_until = hoy` y lo muestra como “vence hoy”; al día siguiente lo muestra como “vencido”.
2. Con `panel_access_enabled = false` y fecha pasada/hoy: el panel no monta; muestra “El acceso al panel está suspendido. El plazo venció el `DD/MM/AAAA`.” + links de contacto.
3. Con `panel_access_enabled = false` y fecha futura/`null`: muestra “El acceso al panel está suspendido.” sin fecha + links.
4. Con `panel_access_enabled = true` y fecha pasada: el panel sigue funcionando (corte manual; no hay gate automático).
5. El link de WhatsApp abre `wa.me` con el número configurado y mensaje prellenado; el de email abre el cliente con asunto/cuerpo prellenados.
6. `npm run check -w @pedidos/admin` y `npm run check -w @pedidos/ops` pasan.
7. `ops/README.md` y `README.md` describen el corte manual y el aviso; no queda “modo consulta”.
8. Prueba manual: suspender `cliente-demo`, verificar el aviso, reanudar con `resume-panel` y no dejarlo suspendido.

## 8. Hallazgos de arquitectura

1. **Duplicación:** reutilizar `whatsappUrl` de `@pedidos/core`; no crear otro helper de WhatsApp. Contactos en `src/data/` (un solo consumidor). No compartir la comparación de fechas con `ops`: son contextos distintos y son pocas líneas.
2. **Lógica fuera de lugar:** `admin-app.ts` es un módulo TS; los `.astro` solo montan. Sin cambios de arquitectura.
3. **Datos:** contactos estáticos en `apps/admin/src/data/support.ts`; estado de acceso en la DB. Correcto.
4. **Dirección de dependencias:** admin → `@pedidos/core`; `ops` no depende de admin ni de core. Sin cambios.
5. **Convenciones:** reutilizar `empty` y `btn btn--link`; tokens existentes; sin colores hardcodeados. No hace falta crear componentes ni props nuevas.
6. **YAGNI:** sin cron, sin email service, sin gracia, sin banner, sin package nuevo.
7. **Deuda existente:** se corrige el mensaje falso y el off-by-one de `list` porque afectan directamente el alcance; no se mezclan otros refactors.
8. **Imports:** `@/data/support` desde `src/lib/admin-app.ts` (alias `@/*`); `./` solo para mismo directorio; `@pedidos/core` para `whatsappUrl`; en `ops`, relativos `.js`.

## 9. Etapas sugeridas

1. **Ops:** corregir `list --panel-due`/etiqueta y actualizar `ops/README.md`.
2. **Admin:** agregar `src/data/support.ts`, corregir el estado bloqueado y los links; actualizar `README.md` §20.
3. **Verificación:** typecheck de ambos workspaces y prueba manual con `cliente-demo`.

No hay cambios de RLS ni de esquema; no requiere review de seguridad por RLS, pero sí el review por tarea del flujo riesgoso por ser multi-archivo.

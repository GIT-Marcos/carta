---
estado: aceptado
fecha: 2026-11-13
---

# Licencia del proyecto: MIT

## Contexto

El código es un activo comercial (sitios a medida como servicio, docs/arquitectura.md §20), pero el desarrollador decidió liberarlo como open source. Sin archivo de licencia, el default legal es "todos los derechos reservados" (Ley 11.723): el derecho nace con la creación, pero queda ambiguo si el repo se comparte (colaborador futuro, demo, backup externo) o se publica. Restricciones: titular único (Marcos), sin contribuidores externos, dependencias todas permissivas (MIT/ISC/CC0/Apache-2.0, verificadas en `node_modules`) — ninguna bloquea la licencia elegida.

## Decisión

Todo el monorepo (`apps/*`, `packages/*`, `ops`) bajo licencia **MIT**, con titular "Marcos". `LICENSE` con el texto estándar (en inglés, forma canónica), campo `"license": "MIT"` en cada `package.json`, y `NOTICE.md` con las licencias de terceros. Toda app `site-<slug>` nueva nace con el campo. El contenido publicado por los negocios (fotos, precios, marca, declaraciones dietéticas) **no** está cubierto por la licencia del código: es del negocio.

## Consecuencias

- Positivas:
  - Default explícito y estándar del ecosistema (Astro y `@supabase/supabase-js` ya son MIT); sin ambigüedad al compartir o publicar el repo.
  - Re-licenciable a futuro: un único titular puede cambiar la licencia.
  - `NOTICE.md` deja asentado qué licencias de terceros entran en los builds.
- Negativas / trade-offs:
  - Cualquiera —incluidos competidores o clientes— puede usar, copiar y modificar la plataforma si accede al código; el activo comercial queda expuesto (decisión asumida).
  - El texto MIT no regula la relación con clientes: eso lo hace el contrato de servicio (papel), y la licencia no lo reemplaza.

## Alternativas consideradas

- **Licencia propietaria (todos los derechos reservados)**: alineada con el modelo de servicio, descartada por decisión del desarrollador de liberar el código.
- **Status quo (sin LICENSE)**: mismo default legal pero ambiguo en la práctica y sin documento.
- **Dual license / open-core (AGPL en `packages/*`)**: no hay comunidad ni contribuidores que la justifiquen; YAGNI.

## Criterios de revisita

- Si cambia el modelo de negocio (por ejemplo, deja de ser un único operador o entra un socio).
- Si un competidor aprovecha el código de forma dañina (evaluar re-licencia o paquetes con licencia distinta).

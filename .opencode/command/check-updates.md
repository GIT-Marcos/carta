---
description: Analiza las dependencias del monorepo (raíz + 6 workspaces) contra las últimas versiones estables y produce un reporte de impacto. NO ejecuta actualizaciones — solo lectura, no modifica nada.
---

# /check-updates

Analiza las dependencias de los 7 manifests del monorepo (raíz + 6 workspaces), obtiene
la última versión estable disponible de cada una, verifica breaking changes y produce un
reporte de impacto con clasificación accionable.

**No ejecuta ninguna actualización.** Solo lee, analiza y reporta: ni `package.json`,
ni `package-lock.json`, ni ningún archivo del proyecto se modifica.

**Uso:**

- `/check-updates` — análisis completo de todas las dependencias
- `/check-updates --workspace @carta/<name>` — análisis enfocado: inventario, fases y
  reporte limitados a las dependencias del workspace indicado; el chequeo de sincronía de
  sus dependencias compartidas se corre igual leyendo los rangos declarados en los demás
  manifests, porque un mismatch afecta al workspace enfocado

El argumento llega vía `$ARGUMENTS`; si contiene `--workspace @carta/<name>`, corre en
modo enfocado (detallado en la FASE 1).

## REGLAS INVIOLABLES

1. **JAMÁS ejecutes comandos que escriben**: `npm install`, `npm update`,
   `npm audit fix`, `npm uninstall`, `npx astro add` ni equivalentes.
2. **JAMÁS modifiques archivos del proyecto** ni ejecutes actualizaciones "para ayudar".
3. **JAMÁS commitees, pushees ni crees PRs.**
4. Sin CI, bots de PRs ni automatización programada: corre bajo demanda del desarrollador.
5. Supabase CLI fuera de alcance: solo reporta su versión si puedes leerla localmente;
   jamás la actualices.
6. Skills (`.agents/skills/`, `skills-lock.json`) fuera de alcance: dominio separado.
7. Reporte en español, entendible para un desarrollador no experto: explica los conceptos
   técnicos cuando aparecen. **JAMÁS expongas secretos del `.env`** (claves ni URLs con
   credenciales).
8. Dato no determinable → indícalo explícitamente como "no determinado".
9. Tras una corrida completa, `git status` no debe mostrar cambios. Verifícalo al final
   (FASE 5).
10. El análisis usa solo herramientas gratuitas del entorno (websearch, MCP Astro docs,
    shell de solo lectura): sin servicios externos pagos.

Si un paso falla (comando, red, registro), DETENTE en ese punto, márcalo "no determinado"
si corresponde y sigue con el resto; no improvises alternativas que escriban.

---

## FASE 1 — INVENTARIO

Lee los 7 manifests del monorepo, cada uno con su path exacto:

1. `package.json` (raíz) — `workspaces` (`apps/*`, `packages/*`, `ops`), `engines.node`
   (`>=22.12.0`) y scripts raíz; no tiene dependencias propias
2. `apps/admin/package.json` — @carta/admin
3. `apps/demo-site/package.json` — @carta/demo-site
4. `apps/landing/package.json` — @carta/landing
5. `packages/core/package.json` — @carta/core
6. `packages/ui/package.json` — @carta/ui
7. `ops/package.json` — @carta/ops

Por cada workspace registra:

- `dependencies` y `devDependencies` con su **rango semver declarado** (ej. `^6.0.3`),
  nunca la versión resuelta en `package-lock.json`
- Marca las **dependencias compartidas** entre workspaces, para deduplicarlas y chequear
  su sincronía: `astro`, `typescript`, `@supabase/supabase-js`, `@astrojs/check`
- Registra aparte las dependencias internas `@carta/*` (rango `*`): son paquetes del
  propio workspace, no dependencias externas

Luego lee, para el análisis de features afectables:

- Los 3 `astro.config.mjs` (`apps/admin/`, `apps/demo-site/`, `apps/landing/`):
  integraciones importadas (`@astrojs/*`, plugins de terceros), configuraciones
  `experimental.*` y features que puedan verse afectadas por actualizaciones
- Los `tsconfig.json` de los workspaces que los tengan (compatibilidad de TypeScript)

**Modo enfocado:** si `$ARGUMENTS` contiene `--workspace @carta/<name>`, el inventario
(y todas las fases siguientes) se limita a las dependencias de ese workspace. Excepción:
el chequeo de sincronía de sus dependencias compartidas se corre igual leyendo los
**rangos declarados** en los demás manifests, porque un mismatch afecta al workspace
enfocado aunque el resto no se analice.

---

## FASE 1.5 — SEGURIDAD

1. Ejecuta `npm audit --json 2>&1` desde la raíz (cubre los workspaces) y parsea el
   output:
   - Cuenta vulnerabilidades por severidad: `critical`, `high`, `moderate`, `low`
   - Hay **critical** o **high** → bandera roja: hallazgo de seguridad prioritario
   - Solo **moderate** o **low** → nota informativa
   - Cero vulnerabilidades → se reporta como "limpio"

2. Compatibilidad de Node:
   - Lee `engines.node` del raíz (`>=22.12.0`)
   - Para cada paquete con salto de **major** o **minor** significativo, busca con
     `websearch`: `"<paquete>" minimum node version`
     (el dato de los saltos lo produce la FASE 2: si esta fase corre primero, deja este
     sub-chequeo pendiente y resuélvelo después de esa fase)
   - Si alguno requiere Node superior al declarado → reporta el conflicto; si no hay
     conflicto, no reportes nada (evita ruido)

**Restricción**: esta fase solo reporta. **JAMÁS ejecutes `npm audit fix`** ni ningún
comando que modifique el proyecto.

---

## FASE 2 — DESCUBRIMIENTO DE VERSIONES

Dato factual de versiones (más barato y confiable que websearch por paquete):

1. Ejecuta `npm outdated --workspaces` desde la raíz. En modo enfocado:
   `npm outdated -w @carta/<name>`.
   - Salir con código 1 cuando hay paquetes desactualizados es el comportamiento normal
     de `npm outdated`; no es un error.
2. Complementa con `npm view <paquete> version` por cada paquete que `npm outdated` no
   haya reportado.
3. Registra por paquete y workspace: **versión actual instalada** (la resuelta por `npm`
   en `package-lock.json`; el rango declarado va aparte, en la sección de sincronía del
   reporte) → última estable disponible, y clasifica la diferencia:
   - **Patch** (x.y.Z): raramente tiene breaking changes
   - **Minor** (x.Y.0): puede traer features nuevos, breaking changes en experimentales
   - **Major** (X.0.0): casi siempre tiene breaking changes

El dato factual se obtiene con `npm`; `websearch` queda reservado para breaking changes
y guías de migración (FASE 3).

---

## FASE 3 — ANÁLISIS DE COMPATIBILIDAD

### Ejes críticos del proyecto (veredicto conjunto por eje)

1. **Trío `@astrojs/check` ↔ `astro` ↔ `typescript`**: deben subir de forma coherente —
   actualizar `astro` puede exigir actualizar los otros dos en la misma tanda. Consulta
   el MCP de Astro docs para la guía de migración de la versión actual a la última y
   completa con `websearch`: `Astro <versión-actual> to <versión-última> migration guide
   breaking changes`.
2. **`@supabase/supabase-js` ↔ API realmente usada**: con `grep`, identifica qué
   superficies del cliente Supabase usa el proyecto en `packages/core`, `ops/` y las
   apps, y crúzalas con los cambios de la nueva versión (el impacto se confirma en la
   FASE 4).
3. **`@types/node` ↔ `engines.node`**: los tipos deben corresponder a la versión de Node
   declarada en el raíz.

### Dependencias de npm genéricas

1. Busca changelog / release notes: `websearch: "<paquete> <versión-actual> changelog
   breaking changes"`.
2. Verifica si los breaking changes impactan APIs que el proyecto usa realmente.
3. Si el paquete es una dependencia de Astro (ej. Vite, Sharp), verifica compatibilidad
   con la versión de Astro.

---

## FASE 4 — IMPACTO EN EL CODEBASE

Para cada breaking change detectado en la FASE 3:

1. Usa `grep` real sobre los tres ámbitos del codebase — `apps/*/src/**`,
   `packages/*/src/**` y `ops/src/**` — para ver si el proyecto usa la API/feature
   afectada:
   - Ejemplo: breaking change en `compressHTML` → busca `compressHTML` en los tres
     ámbitos
   - Ejemplo: cambio en `astro:assets` → busca `astro:assets` y `<Image>` en componentes
2. Clasifica cada resultado:
   - **Afectado directamente** — el proyecto usa la API que cambia
   - **Afectado potencialmente** — podría estar en una ruta que cambia
   - **No afectado** — el cambio no aplica al codebase
   y arma la lista de archivos por veredicto (del grep real, no estimada).
3. Registra las **mejoras disponibles** de la nueva versión: descripción, relevancia
   para este proyecto (alta/media/baja) y esfuerzo de adopción (nulo/bajo/medio/alto).

Nota: los imports `@carta/*` son paquetes internos del workspace, no dependencias
externas.

---

## FASE 4.5 — LIMPIEZA (huérfanas)

1. Extrae los imports con `grep`/`glob` sobre los tres ámbitos — `apps/*/src/**`,
   `packages/*/src/**` y `ops/src/**` (patrón: `import ... from ["']...`, agnóstico a
   comillas simples o dobles — el repo usa ambas). Registra el
   nombre de paquete raíz de cada import (ej. `astro`, `qrcode`, `commander`).
2. Cruza esa lista contra las dependencias declaradas de cada `package.json`: la que no
   aparece en ningún import es **candidata a dependencia huérfana**.
3. Excepciones obligatorias — **NO las reportes como eliminables**:
   - `@astrojs/check`: se usa vía `astro check` (scripts `check` de las apps), no se
     importa directamente
   - `@types/*` (ej. `@types/node`, `@types/qrcode`): nunca se importan, aportan tipos
   - `tsx`: se usa vía el script `ops` de `ops/package.json` (`tsx src/cli.ts`)
   - `@carta/*`: paquetes internos del workspace (la gestión de versiones internas no
     aplica aquí)
4. Por cada huérfana real: indica que no se encontró uso y que es candidata a
   eliminación. **Solo reporta: JAMÁS la elimines ni ejecutes `npm uninstall`.**

---

## FASE 5 — REPORTE

Produce el reporte en español con este formato:

### 1. Resumen de versiones

Una fila **por paquete y por workspace** (no agregues workspaces que no lo declaran):

| Paquete | Workspace(s) | Actual | Última | Diferencia | Riesgo |
|---|---|---|---|---|---|
| astro | admin, demo-site, landing | x.x.x | x.x.x | patch/minor/major | bajo/medio/alto |
| typescript | admin, demo-site, landing, core, ui, ops | x.x.x | x.x.x | ... | ... |

(Acomoda las filas a lo que encontraste; el ejemplo es ilustrativo.)

### 2. Sincronía de dependencias compartidas

Compara los **rangos declarados** en cada `package.json` (ej. `^6.0.3` vs `^5.x`), no
las versiones resueltas en `package-lock.json`. Por cada compartida — `astro`,
`typescript`, `@supabase/supabase-js`, `@astrojs/check` — reporta estado: sincronizada /
mismatch con workspaces y rangos. Un mismatch es un hallazgo del reporte: rangos
desalineados de `astro`/`typescript` rompen builds silenciosamente.

### 3. Estado de seguridad

- Vulnerabilidades (`npm audit`): [limpio / N critical / N high / N moderate / N low],
  con detalle por paquete si las hay.
- Compat Node: [compatible / conflicto detectado + detalle].

### 4. Breaking changes y veredicto

```
#### [paquete] X.Y.Z → A.B.C

**Breaking change:** [descripción concisa]
**Veredicto:** [afectado directamente / potencialmente / no afectado] — [razón específica]
**Archivos:** [lista del grep real, si aplica]
**Acción requerida:** [nada / actualizar código / configuración / dependencias]
```

### 5. Mejoras disponibles

- Feature: [descripción] — Relevancia: [alta/media/baja] — Esfuerzo de adopción:
  [nulo/bajo/medio/alto]

### 6. Dependencias huérfanas

- `[paquete]` — no se detectó uso en los tres ámbitos. Candidata a eliminación.

Con las excepciones de la FASE 4.5 aplicadas (nunca listarlas como eliminables). Si no
hay: "No se detectaron dependencias huérfanas."

### 7. Recomendación final

Clasificación por paquete:

- **Actualizar ahora** — sin riesgo, beneficios claros
- **Esperar** — esperar a que salga una patch de fix
- **Revisar manualmente** — hay breaking changes que requieren evaluación
- **No actualizar** — la versión actual es suficiente, el upgrade no justifica el
  esfuerzo

### 8. Conceptos

Cuando aparezca un concepto técnico en el reporte (rango semver, breaking change,
dependencia transitiva, mismatch de rangos…), explícalo en el momento en lenguaje
sencillo: el reporte debe entenderlo un desarrollador no experto.

### 9. Verificación final y próximos pasos

1. Ejecuta `git status`: **no debe mostrar cambios** tras la corrida. Si muestra
   cambios, deténcete e infórmalo — algo escribió por error (viola la regla 9).
2. Nota de próximos pasos: si el desarrollador acepta una actualización del reporte, se
   ejecuta después como tarea normal (Build) con el gate existente — `npm run check -w`
   en los workspaces afectados, `npm run test -w @carta/core` y `npm run build`; si toca
   `@supabase/supabase-js`, además revisión de las llamadas al cliente en
   `packages/core`/`ops`/apps. **Este comando no ejecuta esa actualización.**

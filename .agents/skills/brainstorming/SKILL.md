---
name: brainstorming
description: Úsala antes de planear o construir una feature ambigua o riesgosa. Aclara el problema, explora alternativas con trade-offs y consigue la decisión explícita del desarrollador antes de escribir un brief o un plan.
---

# Brainstorming

## Propósito

El riesgo no es escribir mal el código: es construir bien lo que no conviene. Antes de un brief o un plan, el problema y la decisión tienen que estar explícitos.

## Mirar antes de preguntar

Leé `AGENTS.md`, `README.md`, los ADR, el código y las skills relacionadas. Nunca preguntes algo que el proyecto ya responde. Si el pedido trae contexto (spec, plan, archivos, conversación previa), leelo antes del primer mensaje.

## La conversación

- Una sola pregunta por mensaje, en lenguaje llano y específica al proyecto.
- Sin menú de opciones por defecto: primero que el desarrollador describa. Usá la herramienta `question` solo para decisiones simples o cuando esté trabado.
- Cubrí: qué es, por qué ahora, goals, non-goals, **anti-goals** (qué haría esto un fracaso aunque funcione), prior art, estado actual y restricciones.
- Decí por qué preguntás: qué cambia según la respuesta.

## Alternativas y decisión

Cuando entiendas el problema, presentá en un mensaje propio 2-3 alternativas reales con trade-offs y una recomendación fundamentada. Descartá las débiles y explicá por qué. **Esperá la decisión del desarrollador.**

## Dimensionar

- **Chico** (1-2 archivos, sin RLS ni esquema): no hay brief ni plan; Build directo.
- **Riesgoso** (RLS, esquema, multi-archivo, difícil de revertir): brief + plan + review por tarea.
- **Decisión de arquitectura**: ADR en `docs/adr/`.

Si el trabajo crece a mitad de camino, parar y subir de nivel.

## HARD-GATE

No se escribe brief, no se escribe plan y no se toca código hasta que el desarrollador decida explícitamente. "Suena bien" sobre una idea no es aprobación de un brief.

## Salida: brief de decisiones

El brief va en `docs/plans/<slug>-brief.md` y contiene:

1. **Problema / objetivo** — qué se resuelve y por qué ahora.
2. **Boundary** — qué NO incluye.
3. **Alternativas consideradas** — las descartadas y por qué.
4. **Decisión** — la elegida y su razón.
5. **Anti-goals** — qué haría esto un fracaso aunque funcione.
6. **Restricciones** — free tier, RLS, un solo ambiente, tamaño del proyecto, etc.
7. **Criterios de aceptación** — verificables, no aspiracionales.
8. **Hallazgos de arquitectura** — resultado de la checklist del proyecto.

## Handoff

Al terminar el brief, `project-planner` no invoca al writer. Termina indicando:

> **Brief definido.** Brief: `docs/plans/<slug>-brief.md`.
> Para continuar, invocá `@plan-writer docs/plans/<slug>-brief.md`.
> El subagente corre aislado; no hereda esta conversación.

## Red flags

| Pensamiento | Realidad |
|---|---|
| "Ofrezco un menú de opciones" | Las opciones dirigen. Primero que describa. |
| "Relleno defaults sensatos" | Decilos en voz alta; un default no dicho no se puede rechazar. |
| "Dijo 'suena bien'" | Aprobó una idea, no un brief que todavía no existe. |
| "Ya entiendo, escribo el plan" | Primero alternativas y decisión. |
| "Es chico, salteo el gate" | Si es chico, no hay brief; si hay brief, hay gate. |

# Specs descartables

Design docs cortos para **features riesgosas**, escritos antes de implementar y **borrados al implementar** (el git history los conserva). Por diseño no se acumulan: una spec cerrada es ruido.

## Cuándo escribir una spec

Solo para features con riesgo de diseño, integración o alcance:

- Build por tenant (shell del storefront).
- Carrito + envío por WhatsApp.
- Login/sesión del admin.
- Theming por paletas en runtime.

No se escriben specs para CRUD triviales ni tareas de pulido.

## Ciclo de vida

1. Se escribe antes de implementar, con el formato de abajo.
2. Se usa como **contrato** para el plan y la implementación.
3. Al implementar: se borra el archivo. Si el diseño cambió en el camino, el resultado queda en el código y en el commit.

## Plantilla

```markdown
# <Título> — Estado: borrador | implementado | descartado

## Objetivo
Qué se logra (1-3 oraciones).

## Alcance
Qué incluye y qué NO incluye (explícito).

## Flujo
Pasos del flujo (código, datos, integraciones).

## Riesgos
Problemas potenciales y mitigaciones.

## Validación
Cómo confirmar que funciona.
```

Convención: estado inicial `borrador`; al descartar por decisión de diseño, cambiar a `descartado` (y borrar en el próximo barrido) en lugar de acumular historial.
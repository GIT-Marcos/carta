---
estado: aceptado
fecha: 2026-09-30
---

# Modelo de autorización de miembros: un solo rol

## Contexto

Los negocios son pequeños (1-3 miembros estimados, §7) y operan su catálogo desde un panel central. La gestión de miembros se realiza solo vía CLI `ops` (service_role); no hay UI de invitación. Las policies RLS actuales tratan a todos los miembros por igual (cualquier miembro gestiona el catálogo de su negocio y puede actualizar la información del negocio). Se evaluó introducir roles (owner/member) para restringir la identidad pública del negocio (whatsapp, instagram, logo, paleta).

## Decisión

Todos los miembros del negocio tienen **los mismos permisos** (un solo rol). No se agrega columna `role` a `business_memberships`, no se introduce RBAC y las policies RLS vigentes se mantienen sin cambios. La gestión de miembros sigue siendo exclusiva de `ops` (service_role).

El modelo de confianza es explícito: cualquier miembro puede modificar la identidad pública del negocio y operar todo el catálogo (incluido el borrado, validado por la DB, §11).

## Consecuencias

- Positivas:
  - Sin migración de esquema ni cambios de RLS: el sistema queda como está.
  - Modelo mental simple para negocios chicos: "todos los que entran, operan".
  - Sin costos de UI/UX para gestionar roles.
- Negativas / trade-offs:
  - Cualquier miembro puede cambiar la identidad pública del negocio (whatsapp/instagram/logo/paleta).
  - No hay forma de limitar borrado ni estados a un subconjunto de miembros.
  - Si un negocio crece más allá del tamaño de confianza, la decisión deberá revisitarse.

## Alternativas consideradas

- **2 roles (owner + member)**: descartado. El equipo confía en sus miembros (1-3 personas); el costo de implementar (columna, policies por rol, UI, ops) no se justifica hoy. El riesgo sobre la identidad del negocio se acepta.
- **RBAC granular (tablas roles/permissions)**: descartado por sobre-ingeniería (YAGNI).
- **Rol viewer (solo lectura)**: descartado; nadie mira sin tocar en equipos de este tamaño.

## Criterios de revisita

Reevaluar esta decisión cuando ocurra alguno de estos eventos:

- Un negocio supera ~3-5 miembros o hay pedidos de separar permisos.
- Se implementa UI de gestión de miembros (la policy de escritura en `business_memberships` debería exigir rol owner en ese momento).
- Aparece una necesidad real de rol de solo lectura o de restringir la identidad del negocio.
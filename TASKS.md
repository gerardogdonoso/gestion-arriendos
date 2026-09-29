# TASKS.md — Gestión de Arriendos
> **Dueño:** Gerardo · **Actualizar cuando:** se abre o cierra cualquier tarea
> **Leer cuando:** antes de empezar a trabajar, siempre

## Milestone 0 — Fundacional (hecho)
- [x] **TASK-0** App construida y desplegada en Vercel; CI (typecheck + tests) en cada push; git; puertas de documentación instaladas (`tools/docs-gate.py` + hooks)

## Milestone 1 — Precio histórico por mes
- [ ] **TASK-1** Historizar el precio de arriendo por mes (`MontoVigencia` + helper `montoVigenteEn`); distinguir corrección-de-tipeo vs aumento; cobrar cada mes al precio de entonces · Implementa: [RN-008, RN-017] (C-6) · Ver `docs/DECISION-LEDGER.md` DT-004
      DoD: `npx vitest run` en verde con tests de `montoVigenteEn` + caso Marco (un mes pagado al precio viejo no genera deuda al subir el arriendo)

## Milestone 2 — Higiene de documentación
- [ ] **TASK-2** Reconciliar los contratos de API en `docs/SPEC.md` con el código (bodies/responses de endpoints, nombres de funciones, conteo de habitaciones) · Implementa: [PR-002, PR-003] (C-6)
      DoD: la puerta `tools/docs-check.py` en verde y cada endpoint del SPEC calza con su `route.ts`
- [ ] **TASK-3** Eliminar el endpoint huérfano `app/api/habitaciones/route.ts` (código muerto: dice 20 habitaciones e ignora el piso) · Implementa: [PR-007] (C-6)
      DoD: la ruta ya no existe y `npx tsc --noEmit` en verde

## Estado  [C-1: única fuente del estado vivo; CLAUDE.md solo apunta aquí]
- App **en producción y verificada** (Vercel, deploy Ready). B-004 (baja y recaudación esperada) está hecho en local y **pendiente de commit y deploy**. 69/69 tests, tipos OK en local.
- Cerrado esta sesión: 2 bugs de recaudación (B-001, B-002), baja con `fechaBaja`, habitación 19, auditoría de documentación.
- Pendiente principal: **TASK-1** (precio por mes). TASK-2 corre en una sesión en paralelo.

### Flags vivos  [G-10]
| Flag | Tipo | Dueño | Condición de retiro | Alta |
|------|------|-------|---------------------|------|
| <sin flags vivos> | — | — | — | — |

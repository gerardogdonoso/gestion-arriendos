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

## Milestone 3 — Avisos push al celular
- [ ] **TASK-4** Aviso push al celular cuando vence el plazo de pago (service worker, dispositivos registrados, cron diario propio, una sola vez por plazo) · Implementa: [AL-009, PR-009, PR-010, RN-019, RN-020, RN-021, DA-017, DA-018, CE-006, CA-007] (C-6) · Ver `docs/DECISION-LEDGER.md` DT-005
      DoD: `npx vitest run` en verde con los tests de avisos; en el iPhone del dueño (app instalada en la pantalla de inicio) se activan los avisos y el aviso de prueba llega con la app cerrada; al vencer un plazo real llega una sola notificación

## Estado  [C-1: única fuente del estado vivo; CLAUDE.md solo apunta aquí]
- App **en producción y verificada** (Vercel, deploy Ready). B-004 (baja y recaudación esperada) desplegado en el commit 8435c2b (69/69 tests en ese commit).
- **TASK-4 (avisos push al celular):** desplegado (commit 5db6495; 156/156 tests; migración, claves y cron verificados en producción). El dueño registró su iPhone (2026-09-30), pero NUNCA se ha visto una notificación del sistema en el iPhone: ni la de prueba ni las reales de 1-4 y 1-5 (enviadas el 1-oct y reenviadas el 2-oct; Apple las aceptó). Causa probable, sin comprobar: la app está instalada desde una dirección protegida por Vercel Authentication (`gestion-arriendos-janogd-3490s-projects.vercel.app`). Falta: reinstalarla desde `https://gestion-arriendos-three.vercel.app`, reactivar los avisos y confirmar que se ve una notificación del sistema. Recién ahí se marca `[x]`.
- Cerrado esta sesión: 2 bugs de recaudación (B-001, B-002), baja con `fechaBaja`, habitación 19, auditoría de documentación.
- Pendiente principal: **TASK-1** (precio por mes). TASK-2 corre en una sesión en paralelo.

### Flags vivos  [G-10]
| Flag | Tipo | Dueño | Condición de retiro | Alta |
|------|------|-------|---------------------|------|
| <sin flags vivos> | — | — | — | — |

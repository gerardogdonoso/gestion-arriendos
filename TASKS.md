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

## Milestone 4 — Alta con abono parcial
- [ ] **TASK-5** Registrar un arrendatario que entrega parte del arriendo al entrar: el abono se guarda por lo recibido y el mes de entrada queda sin confirmar (abonado, no pagado); validación `0 < recibido < monto` compartida entre formulario y API; campo «Monto recibido» visible; cierre de la fuga del abono inicial en el alta completa · Implementa: [RN-015, RN-017, RN-018, CA-002, CA-008] (C-6) · Ver `docs/decisiones_negocio.md` D-09 y `docs/BUG-LEDGER.md` B-005
      DoD: `npx vitest run` en verde con los tests de `lib/negocio/alta.test.ts`, `lib/validaciones/alta.test.ts` y `lib/negocio/abonos.test.ts`; desplegado; el dueño registra al arrendatario real con 100.000 de 150.000 y en la base (solo lectura) queda 1 `Abono` y 0 `PagoMensual` del mes de entrada

## Estado  [C-1: única fuente del estado vivo; CLAUDE.md solo apunta aquí]
- App **en producción y verificada** (Vercel, deploy Ready). B-004 (baja y recaudación esperada) desplegado en el commit 8435c2b (69/69 tests en ese commit).
- **TASK-4 (avisos push al celular):** desplegado (commit 5db6495; 156/156 tests; migración, claves y cron verificados en producción). El dueño registró su iPhone (2026-09-30). Los avisos reales de 1-4 y 1-5, reenviados a mano el 2-oct (17:07), SÍ se mostraron como notificaciones en el iPhone (lo confirmó el dueño). Antes no se habían visto (1-oct 09:44 y pruebas del 30-sep); causa sin comprobar (sospecha: la app estaba abierta en pantalla). Falta: ver un aviso que llegue SOLO por el cron programado (el 5-oct vencen ~9 plazos a la vez). Recién ahí se marca `[x]`.
- **TASK-5 (alta con abono parcial):** código y tests listos en local (2026-10-06), pendiente de deploy y de la prueba real del dueño.
- **B-007 (octubre inflado en 300.000):** RESUELTO el 2026-10-25: el dueño corrió `scripts/reparar-b006-octubre.mjs --aplicar` y el panel de octubre quedó en esperado 2.510.000, recaudado 2.210.000, falta 300.000 (verificado en solo lectura). Script y registro de bugs en 6f42524, subido a `main` el 2026-12-05. Falta ver el arreglo de B-006 en un registro real con pago completo (hoy solo lo cubren las pruebas).
- **B-008 (lo que sobra de un abono se pierde al confirmar el mes):** ABIERTO desde el 2026-12-01. Benjamín (hab 2-3): 130.000 del 1-dic quedaron sin contar para diciembre. Arreglado y subido a `main` el 2026-12-05: lo que sobra al pagar un mes sigue como abono (D-11, `creditoDisponible`); con él Benjamín queda con 130.000 de abono y debe 20.000, sin tocar registros. Falta: que el dueño vea en la ficha los 130.000 de abono; recién ahí se cierra.
- **B-009 (la ficha no muestra el historial de abonos):** ABIERTO desde el 2026-12-05. Arreglado y subido a `main` el 2026-12-05: la ficha muestra todos los abonos registrados con fecha y monto, y las fechas ya no se corren un día. Pendiente de decidir: la fecha de cada mes pagado (hoy el día de pago, no cuándo se pagó) y si la recaudación debe contar los abonos antes de completar el mes. Falta que el dueño lo vea en la ficha.
- Cerrado esta sesión: 2 bugs de recaudación (B-001, B-002), baja con `fechaBaja`, habitación 19, auditoría de documentación.
- Pendiente principal: **TASK-1** (precio por mes). TASK-2 corre en una sesión en paralelo.

### Flags vivos  [G-10]
| Flag | Tipo | Dueño | Condición de retiro | Alta |
|------|------|-------|---------------------|------|
| <sin flags vivos> | — | — | — | — |

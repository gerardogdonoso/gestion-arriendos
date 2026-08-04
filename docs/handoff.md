# handoff.md — historia de sesiones
> Rol: memoria (qué se hizo, qué quedó pendiente y cómo verificarlo).
> NUNCA el lugar donde viven las reglas — las reglas se promueven a CLAUDE.md.

## 2026-08-03 — Suite de disciplina (crea-suite, nivel MINI-adaptado)
- Hecho: montada la capa de disciplina (ledgers, TASKS, PROJECT-PROFILE, AGENTS, este
  handoff, SUITE-STATE, `docs/catalogo-reglas.md`) + puertas automáticas (`tools/` + hooks).
  No se regeneró diseño: BRD/SPEC ya lo cubren.
- Pendiente: **TASK-1** (precio por mes). Verificar con `npx vitest run` + `python tools/docs-gate.py --root .`.

## 2026-07-31 / 07-21 — Bugs de recaudación, habitación 19, auditoría de docs
- Hecho: B-001 (el día de la baja cambiaba la contabilidad), B-002 (mes pagado con deuda
  fantasma al subir el arriendo), baja con `fechaBaja`, habitación 19, corrección de la
  deriva de documentación, CLAUDE.md adelgazado. Todo desplegado en Vercel.
- Cómo verificar: deploy Ready en Vercel; 64/64 tests; la puerta `tools/docs-gate.py` en verde.

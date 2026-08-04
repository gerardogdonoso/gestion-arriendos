# SUITE-STATE — estado de la cascada (memoria externa del orquestador)
> Regla: commit primero, fila después. `generado`/`aprobado` NO se regeneran al reanudar;
> `en curso` al reanudar = descartar parcial y regenerar; un cambio en un doc aprobado marca
> `invalidado` a sus dependientes.
>
> **Entorno (degradaciones):** generada desde Claude Code con cwd en el repo hermano
> `sistema-acceso-energia`. `degradado: hooks` — el `.claude/settings.json` de este repo se
> escribió como archivo, pero los hooks `Stop`/`SessionStart` solo dispararán al abrir
> gestion-arriendos como proyecto en Claude Code. El `pre-commit` de git sí aplica ya.

| Paso | Documento | Estado | Fecha | Commit |
|------|-----------|--------|-------|--------|
| 0.4 | Puerta de calidad del BRD (§13 sin pendientes) | aprobado | 2026-08-03 | — |
| 0.5 | PROJECT-PROFILE.md (nivel MINI-adaptado) | aprobado | 2026-08-03 | pendiente |
| 0.6 | tools/ + hooks + .gitattributes | generado | 2026-08-03 | pendiente |
| gen | DECISION-LEDGER.md (DT-001..DT-004) | generado | 2026-08-03 | pendiente |
| gen | BUG-LEDGER.md (B-001, B-002) | generado | 2026-08-03 | pendiente |
| gen | TASKS.md | generado | 2026-08-03 | pendiente |
| gen | CHANGELOG.md / TEST-LOG.md | generado | 2026-08-03 | pendiente |
| gen | AGENTS.md | generado | 2026-08-03 | pendiente |
| gen | handoff.md | generado | 2026-08-03 | pendiente |
| gen | docs/catalogo-reglas.md | generado | 2026-08-03 | pendiente |
| gen | CLAUDE.md (secciones P-2 nuevas) | en curso | 2026-08-03 | pendiente |
| cierre | verificación §5 + gate VERDE | pendiente | — | — |

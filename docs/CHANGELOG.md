# CHANGELOG — cambios con evidencia (C-3)
> **Dueño:** Gerardo · **Actualizar cuando:** cada cambio (qué, por qué, cómo se verificó).

## 2026-08-13 — Contador de habitaciones ocupadas  [DEPLOY]
- Qué: la pantalla principal muestra "X de N ocupadas · M libres" arriba de la leyenda. N sale de `lib/negocio/habitaciones.ts`; X cuenta las habitaciones con arrendatario activo.
- Por qué: pedido del dueño (dato de ocupación a la vista, sin entrar a contar cuadritos).
- Verificado: 64/64 tests, `npx tsc --noEmit` OK; se deriva de la grilla ya cargada, sin consultas nuevas a la base (commit 4e650ec).

## 2026-08-03 — Suite de documentación e ingeniería (crea-suite)
- Qué: se generó la capa de disciplina (ledgers, TASKS, PROJECT-PROFILE, AGENTS, handoff, SUITE-STATE) + puertas automáticas (`tools/` + hooks de Claude Code + pre-commit).
- Por qué: formalizar la disciplina anti-regresión y anti-deriva que hasta ahora era manual.
- Verificado: `tools/docs-gate.py` en VERDE.

## 2026-07-31 — Habitación 19 + corrección de deriva de docs  [DEPLOY]
- Qué: se agregó la habitación 19 al piso 1 (PISOS centralizado en `lib/negocio/habitaciones.ts`); se corrigió la deriva de docs detectada por auditoría; CLAUDE.md adelgazado.
- Por qué: pedido del dueño + la documentación contradecía al código (semáforo, RN-013, penalización).
- Verificado: 64/64 tests, tsc OK; deploy Ready en Vercel (commits d5c38c7, d003275).

## 2026-07-21 — Precio histórico correcto + baja independiente del día  [DEPLOY]
- Qué: recaudación cuenta la foto del mes confirmado (B-001, B-002); baja cierra por lo realmente abonado + `fechaBaja`.
- Por qué: dos bugs reales de contabilidad.
- Verificado: 64/64 tests, tsc OK; migración `add_fecha_baja` aplicada en Neon (commit 27d3322).

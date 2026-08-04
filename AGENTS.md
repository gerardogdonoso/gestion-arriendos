# AGENTS.md

Las reglas, arquitectura y estado de este proyecto viven en **CLAUDE.md** (canónico).
Léelo COMPLETO antes de actuar; sus reglas son obligatorias para todo agente.

Resumen mínimo: app web (Next.js + Prisma + PostgreSQL) para pagos, prórrogas y recaudación
de un hostal de arriendo de habitaciones · Fuente de verdad de negocio en `docs/BRD.md` ·
Antes de proponer, lee `docs/DECISION-LEDGER.md` y `docs/BUG-LEDGER.md` (no repitas ideas
descartadas ni bugs ya aprendidos) · Verifica contra la fuente de verdad (DB/endpoint),
NUNCA contra la UI · Bug cerrado = test o regla (C-5).

Comandos: build `npm run build` · test `npm test` · run `npm run dev` · typecheck `npm run typecheck`
(copia de CLAUDE.md §8 — actualizar juntos).

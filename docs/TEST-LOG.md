# TEST-LOG — pruebas y su vigencia (C-3)
> **Dueño:** Gerardo · **Actualizar cuando:** cada prueba; antes de testear, revisa si ya se probó y sigue válido.

| Fecha | Qué se probó | Cómo | Resultado | ¿Sigue válido? |
|-------|--------------|------|-----------|----------------|
| 2026-09-07 | Días vencidos: no se reinician al cambiar de mes (B-003) | `npx vitest run` + `npx tsc --noEmit` | 68/68 verde, tipos OK | sí |
| 2026-09-07 | Contador de ocupación (no rompe la grilla ni el semáforo) | `npx tsc --noEmit` + `npx vitest run` | 64/64 verde, tipos OK | sí |
| 2026-08-03 | Puertas de la suite (IDs, rutas, C-5, frescura) | `python tools/docs-gate.py --root .` | VERDE | sí |
| 2026-07-31 | Suite completa tras habitación 19 + docs | `npx vitest run` | 64/64 verde | sí |
| 2026-07-21 | Recaudación: día de baja + monto histórico | npx vitest run `lib/negocio/recaudacion.test.ts` | 12/12 verde | sí |

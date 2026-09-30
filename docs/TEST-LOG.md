# TEST-LOG — pruebas y su vigencia (C-3)
> **Dueño:** Gerardo · **Actualizar cuando:** cada prueba; antes de testear, revisa si ya se probó y sigue válido.

| Fecha | Qué se probó | Cómo | Resultado | ¿Sigue válido? |
|-------|--------------|------|-----------|----------------|
| 2026-09-30 | Entrega del aviso de prueba a un iPhone REAL (AL-009) | El dueño registró su iPhone (iOS 18.7) desde `/avisos` y tocó «Enviar aviso de prueba» (3 llamadas a `/api/push/prueba` en `vercel logs`, sin errores de envío; el dispositivo sigue registrado) | Llegó (lo confirmó el dueño) | sí; falta confirmar con la app cerrada y el primer aviso real por un plazo vencido |
| 2026-09-30 | Avisos push en PRODUCCIÓN, sin iPhone (AL-009): migración, rutas públicas y protegidas, cron con secreto | consulta de solo lectura a la base + `curl` sin credenciales + `vercel crons list` + `vercel crons run /api/push/cron` + `vercel logs` | migración aplicada (tablas nuevas vacías, 25 arrendatarios intactos); `/sw.js` 200; `/api/push/clave` 401; `/avisos` 307 a `/login`; `/api/push/cron` 401 sin secreto y 200 disparado por Vercel; 2 crons registrados | sí; falta la entrega real a un iPhone con la app cerrada |
| 2026-09-29 | Avisos push (AL-009): a quién y cuándo se avisa, una sola vez, envío, validación y login de las rutas nuevas; cifrado y service worker simulados | `npx vitest run` + `npx tsc --noEmit` + `npx next build` + pruebas de humo locales (cifrado con un teléfono simulado; service worker en entorno simulado) + mutaciones | 156/156 verde, tipos y build OK; 9 mutaciones atrapadas (6 de la lógica de avisos, 3 de seguridad del middleware) | sí, salvo la entrega real a un iPhone (pendiente) |
| 2026-09-29 | Recaudación: una baja no espera meses impagos (B-004): caso Daniel, mutación y medición con datos reales | `npx vitest run` + `npx tsc --noEmit` + medición antes/después con los 25 arrendatarios reales (solo lectura) | 69/69 verde, tipos OK; con la mutación fallan 5 tests; agosto 94% → 100%, resto de meses idéntico | sí |
| 2026-09-07 | Días vencidos: no se reinician al cambiar de mes (B-003) | `npx vitest run` + `npx tsc --noEmit` | 68/68 verde, tipos OK | sí |
| 2026-09-07 | Contador de ocupación (no rompe la grilla ni el semáforo) | `npx tsc --noEmit` + `npx vitest run` | 64/64 verde, tipos OK | sí |
| 2026-08-03 | Puertas de la suite (IDs, rutas, C-5, frescura) | `python tools/docs-gate.py --root .` | VERDE | sí |
| 2026-07-31 | Suite completa tras habitación 19 + docs | `npx vitest run` | 64/64 verde | sí |
| 2026-07-21 | Recaudación: día de baja + monto histórico | npx vitest run `lib/negocio/recaudacion.test.ts` | 12/12 verde | reemplazada por la fila del 2026-09-29 (B-004): los 2 tests de fecha de baja se sustituyeron |

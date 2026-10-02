# CHANGELOG — cambios con evidencia (C-3)
> **Dueño:** Gerardo · **Actualizar cuando:** cada cambio (qué, por qué, cómo se verificó).

## 2026-09-30 — Avisos push al celular cuando vence un plazo de pago (AL-009, DT-005)  [DEPLOY]
- Qué: notificación en el celular del administrador (iPhone con la app instalada en la pantalla de inicio, o un PC) cuando el plazo de pago de un arrendatario vence sin pago confirmado, o sea cuando su habitación pasa a rojo; una sola vez por plazo. Pantalla nueva `/avisos` (activar, probar, desactivar, últimos avisos); cron diario nuevo `/api/push/cron`, independiente del de WhatsApp; `public/sw.js`; dos tablas nuevas (`PushSuscripcion`, `AvisoVencimiento`); dependencia nueva `web-push`.
- Por qué: pedido del dueño: enterarse cuando vence el plazo sin abrir la app y sin depender de WhatsApp.
- Verificado en local: 156/156 tests, `npx tsc --noEmit` OK, `npx next build` OK (sin correr migraciones). El aviso se cifra para el servicio de Apple y un teléfono simulado lo descifra; el service worker muestra siempre la notificación. Desplegado en el commit 5db6495 con las claves VAPID ya cargadas en Vercel (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`): Vercel en success (producción), CI en success, migración `20260929000000_add_push_avisos` aplicada (consulta de solo lectura: tablas nuevas vacías, `Arrendatario` intacta con 25 filas). En producción: `/sw.js` público (200, sin caché), `/api/push/clave` y `/avisos` exigen sesión (401 y 307), `/api/push/cron` sin secreto responde 401; `vercel crons run /api/push/cron` respondió 200 (secreto, claves y tablas OK; 0 dispositivos aún); Vercel tiene registrados los 2 crons. CORRECCIÓN 2026-10-02: el 2026-09-30 se anotó que «el aviso de prueba llega», pero NO era una notificación del sistema (probablemente el mensaje verde dentro de la app): el dueño aclaró que nunca se ha visto una notificación en su iPhone. El 1-oct (12:44 UTC) el cron detectó y envió los avisos reales de 1-4 y 1-5 y el 2-oct (20:07 UTC) se reenviaron; en ambos casos Apple aceptó el envío (los registros de `AvisoVencimiento` quedaron), y la detección se reprodujo con datos reales. Hallazgo: la app del dueño está instalada desde `gestion-arriendos-janogd-3490s-projects.vercel.app`, una dirección protegida por Vercel Authentication (`ssoProtection: all_except_custom_domains`): sin sesión, `/manifest.json`, `/sw.js` y el ícono responden 302 al inicio de sesión de Vercel, mientras que la dirección pública `gestion-arriendos-three.vercel.app` los sirve normal. Esa hipótesis quedó DESCARTADA el mismo día: al reenviarse los avisos reales de 1-4 y 1-5 (17:07) SÍ se mostraron como notificaciones en el iPhone, con la app instalada desde esa misma dirección protegida (lo confirmó el dueño). Por qué no se vieron antes (1-oct 09:44 y las pruebas del 30-sep) sigue sin comprobarse; sospecha: la app estaba abierta en pantalla. La dirección protegida queda anotada solo como riesgo: si caduca la sesión de Vercel, la app pide el inicio de sesión de Vercel.

## 2026-09-29 — Una baja ya no deja meses impagos en la recaudación esperada (B-004)  [DEPLOY]
- Qué: en la recaudación, todo mes SIN pago de un arrendatario dado de baja deja de esperarse (antes solo se excluía desde el mes de la baja). Los meses con pago siguen contando enteros. El cálculo ya no lee `fechaBaja` ni `updatedAt`.
- Por qué: Daniel (baja el 18-sep) no pagó agosto ni septiembre; septiembre no se esperaba, pero agosto seguía en "falta por recaudar 150.000" (94%). Decisión del dueño: a quien se da de baja por no pagar, esa plata no vuelve y no debe figurar como esperada.
- Verificado: 69/69 tests (los de recaudación pasan de 12 a 13; el test que fijaba la regla vieja se invirtió), `npx tsc --noEmit` OK. Con los 25 arrendatarios reales (18 activos + 7 bajas, año 2026, 29-sep) el único cambio es agosto: esperado 2.510.000 → 2.360.000, falta por recaudar 150.000 → 0, 94% → 100%; lo recaudado y el total anual (23.220.000) quedan idénticos. Deploy de producción en success en Vercel y CI (Typecheck + Tests) en success (commit 8435c2b).

## 2026-09-07 — Los días vencidos ya no vuelven a cero al cambiar el mes (B-003)  [DEPLOY]
- Qué: el contador de días vencidos se ancla en el vencimiento del PRIMER mes impago, no en el del mes en curso ni en el impago más reciente. `ultimoMesConDeuda` pasa a ser `primerMesConDeuda`.
- Por qué: Daniel debía agosto; el 3-sep marcaba 30 días vencidos y el 4-sep (su día de pago) volvió a cero.
- Verificado: 68/68 tests (4 nuevos de regresión), `npx tsc --noEmit` OK. Daniel pasa de "3d venc" a "34d venc".

## 2026-09-07 — Contador de habitaciones ocupadas  [DEPLOY]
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

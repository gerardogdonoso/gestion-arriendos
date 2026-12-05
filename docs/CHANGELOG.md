# CHANGELOG — cambios con evidencia (C-3)
> **Dueño:** Gerardo · **Actualizar cuando:** cada cambio (qué, por qué, cómo se verificó).

## 2026-12-05 — Lo que sobra al pagar un mes queda como abono; la ficha muestra todos los abonos (B-008, B-009, D-11)
- Qué: `creditoDisponible` (`lib/negocio/abonos.ts`) reemplaza la suma de `abonosDelCiclo` en las 6 partes que la usaban (ficha, «+ Abono», registrar y editar abono, `POST /api/pagos-mensuales`, cierre por baja): lo que sobra al pagar un mes sigue como crédito del mes siguiente. La ficha agrega «Abonos registrados» (todos, con fecha y monto) y las fechas de abonos se pintan en UTC (antes, en Chile, un día antes).
- Por qué: el 2026-12-01 se perdieron 130.000 de la hab 2-3 al pagar noviembre (B-008), y el dueño no podía ver sus registros de dinero en la ficha (B-009). Regla del dueño (D-11): lo que sobra completa el mes pendiente y el resto queda como abono del mes siguiente, que sigue en rojo hasta completarse.
- Verificado: 275/275 tests (9 nuevos en `lib/negocio/abonos.test.ts`); `npx tsc --noEmit` OK; puerta de docs VERDE; comparación en solo lectura sobre la base de producción con las funciones reales: 33 fichas, 32 iguales, solo la hab 2-3 cambia (0 → 130.000). Subido a `main` el 2026-12-05 (2ec3a40, deploy success); el dueño lo vio en la ficha de la hab 2-3 el 2026-12-05.

## 2026-10-06 — Botón de la ficha: «Pagar con abono» en vez del texto con montos (D-09)
- Qué: con abonos registrados el botón se llama «Pagar con abono» (gris y bloqueado mientras los abonos no alcanzan para el mes; verde cuando alcanzan); sin abonos sigue «Confirmar pago» (verde). Reemplaza «Abonado $100.000 · faltan $50.000» (gris) y «Pagar con créditos» (verde). Mismo nombre en el aviso del formulario de alta, BRD (RN-015, CA-008), D-09, handoff y SPEC §3.5b/§7.2 (que además se corrigió: describía estados que el botón ya no tenía).
- Por qué: pedido del dueño: el texto con montos era muy largo para el botón y los montos ya salen en la barra de la ficha; «cuando hay abono registrado cambia el label a pagar con abono, y sin abono se llama confirmar pago».
- Verificado: solo cambian textos (sin cambio de lógica); `npx tsc --noEmit` OK; 198/198 tests; puerta de docs VERDE. Pendiente: verlo en pantalla (no se renderizó) y commit/deploy con el OK del dueño.

## 2026-10-06 — Alta con abono parcial: el mes queda abonado, no pagado (B-005, B-006, D-09)
- Qué: al registrar un arrendatario con «Abono parcial recibido» (100.000 de 150.000) se guarda solo el abono; el mes de entrada queda sin confirmar (rojo si el día de pago ya llegó) y se cierra desde la ficha con «+ Abono» y «Pagar con créditos». Campo «Monto recibido» con etiqueta propia y aviso en vivo («de $150.000 → quedarán pendientes $50.000»); validación `0 < recibido < monto` compartida entre formulario y API (`lib/validaciones/alta.ts`); la lógica del alta y el backfill D-01 viven en `lib/negocio/alta.ts`; el botón de la ficha dice «Abonado $100.000 · faltan $50.000»; el parcial no está disponible en registro histórico. En el alta completa, el abono inicial y la confirmación del mes llevan el mismo instante, así el abono ya no vuelve a contar en el ciclo siguiente. Commits fbabd1b (refactor), 2f3980c (B-005), 193e800 (B-006).
- Por qué: el dueño iba a registrar a alguien que paga 100.000 de 150.000 y el sistema dejaba el mes como pagado con 100.000 (los 50.000 desaparecían de todas partes), y el campo del monto era fácil de pasar por alto. Decisión del dueño (2026-10-05): «se marca en rojo y no queda como pagado, queda como abonado».
- Verificado: 198/198 tests (42 nuevos: `lib/negocio/alta.test.ts`, `lib/validaciones/alta.test.ts`, `lib/negocio/abonos.test.ts`, +1 en avisos); los 5 tests de B-005/B-006 estaban rojos antes de cada cambio; 5 mutaciones a propósito atrapadas (parcial confirma el mes; `confirmadoEn` a la fecha de entrada; parcial igual al arriendo; parcial en histórico; corte `>=`); `npx tsc --noEmit` OK; `npx next build` OK (sin migrar); puerta de docs VERDE. Medido en producción (solo lectura, 2026-10-05): 0 altas parciales previas; 5 de 6 altas completas con la fuga potencial, 0 expuestas hoy. Pendiente de deploy y de la prueba real del dueño.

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

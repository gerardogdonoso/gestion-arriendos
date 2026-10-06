# handoff.md — historia de sesiones
> Rol: memoria (qué se hizo, qué quedó pendiente y cómo verificarlo).
> NUNCA el lugar donde viven las reglas — las reglas se promueven a CLAUDE.md.

## 2026-10-06 — Alta con abono parcial (TASK-5)
- Hecho en local (3 commits: fbabd1b refactor, 2f3980c B-005, 193e800 B-006), SIN push: el alta con «Abono parcial recibido» guarda solo el abono y deja el mes sin confirmar (abonado, no pagado); validación `0 < recibido < monto` compartida entre formulario y API; campo «Monto recibido» visible con aviso en vivo; parcial no disponible en registro histórico; el abono inicial del alta completa ya no vuelve a contar en el ciclo. Decisiones D-09 y DT-006; reglas RN-015 (dos opciones reales) y CA-008; bugs B-005 y B-006.
- Pendiente: push a `main` (despliega) con el OK del dueño. Después, el dueño registra al arrendatario real (100.000 de 150.000) y se verifica en la base, solo lectura (script de medición filtrando `Arrendatario.createdAt` posterior al deploy): 1 `Abono` de 100.000 y 0 `PagoMensual` del mes de entrada; tras «+ Abono» 50.000 y «Pagar con créditos», un `PagoMensual` de 150.000. Marcar TASK-5 `[x]` entonces.
- Consecuencia aceptada (D-09): si el día de pago es el de entrada, la habitación queda en rojo ese día y a la mañana siguiente llega un aviso push; el dueño no lo objetó (si lo veta: `<` → `<=` en `lib/negocio/avisos.ts` y RN-020).
- Fuera de alcance, para TASK-2: el formulario dice «Inmutable» en la fecha de entrada (contradice D-07); `GET /api/arrendatarios/[id]` calcula `abonosDisponibles` con otra fórmula (sin consumidor en la UI); el backfill decide el mes en curso con el día en UTC.

## 2026-09-29 — Avisos push al celular (TASK-4)
- Hecho y desplegado (commit 5db6495, 2026-09-30): aviso en el celular cuando vence el plazo de pago, una sola vez por plazo. Piezas: `lib/negocio/avisos.ts` (a quién y cuándo), `lib/push/*` (envío con `web-push` y reparto), rutas `/api/push/*`, `public/sw.js`, pantalla `/avisos`, dos tablas nuevas y un segundo cron en `vercel.json`. Decisión en DT-005; requisitos en BRD AL-009 y RN-019 a RN-021.
- Ya hecho: claves VAPID cargadas en Vercel (`CRON_SECRET` ya existía); migración aplicada; Vercel en success; los 2 crons registrados; el cron probado en producción con `vercel crons run` (200, 0 dispositivos). Hecho el 2026-09-30 (00:52 hora de Chile): el dueño registró su iPhone (`PushSuscripcion` #1, servicio de Apple). CORRECCIÓN 2026-10-02: lo que se tomó como «el aviso de prueba llega» NO fue una notificación del sistema; no se había visto ninguna en el iPhone hasta el reenvío del 2-oct. El 1-oct (12:44 UTC) el cron detectó y envió los avisos reales de 1-4 y 1-5 (Apple los aceptó; la detección se reprodujo con datos reales) y el 2-oct (20:07 UTC) se reenviaron (se borraron sus 2 filas de `AvisoVencimiento` y se corrió `MSYS_NO_PATHCONV=1 vercel crons run /api/push/cron`) con el mismo resultado. Hallazgo: la app del dueño está instalada desde `gestion-arriendos-janogd-3490s-projects.vercel.app`, protegida por Vercel Authentication (`ssoProtection: all_except_custom_domains`): sin sesión, `/manifest.json`, `/sw.js` y `/icon-192.png` responden 302 a `vercel.com/sso-api`; `gestion-arriendos-three.vercel.app` los sirve con 200. Esa hipótesis quedó DESCARTADA el mismo día: al reenviarse los avisos (17:07) SÍ se mostraron como notificaciones en el iPhone, con la app instalada desde esa misma dirección protegida (lo confirmó el dueño). Por qué no se vieron antes (1-oct 09:44 y las pruebas del 30-sep) sigue sin comprobarse; sospecha: la app estaba abierta en pantalla. Pendiente: (1) ver un aviso que llegue SOLO por el cron programado de las 12:00 UTC (el del 1-oct sí corrió y dejó registros); el 5-oct vencen ~9 plazos a la vez (9 habitaciones con día de pago 5), así que si no han pagado llegarán ~9 avisos juntos: decidir con el dueño si prefiere un aviso resumen cuando hay muchos; (2) si vuelve a no verse un aviso, agregar diagnóstico en el teléfono (el service worker anota cada push recibido y si `showNotification` funcionó) y guardar en la base el resultado de cada envío, porque los logs de Vercel Hobby duran ~1 hora. Nota: en iPhone los avisos web NO admiten botones (`Notification.actions` sin soporte en Safari iOS según MDN browser-compat-data): se descartan tocándolos (abren la ficha de la persona) o deslizándolos. Nota: en `vercel logs` la primera llamada a `/api/push/prueba` sale con nivel `error` solo por el aviso de deprecación DEP0169 (`url.parse`) de la librería `web-push`; es inofensivo, un fallo real de envío deja una línea «envío falló».
- NO probado: que el aviso llegue a un iPhone real y con la app cerrada (solo se probó el cifrado y el service worker en simulación).
- Decisión abierta (DT-005): el aviso sale por cada plazo vencido, también a quien ya estaba en rojo por un mes anterior. Si el dueño prefiere avisar solo cuando pasa de verde a rojo, se cambia RN-019.

## 2026-09-29 — Una baja ya no deja meses impagos en la recaudación esperada (B-004)
- Hecho: en `computarRecaudacion`, todo mes sin pago de una baja se excluye de lo esperado (antes solo desde el mes de la baja). Daniel: agosto pasó de 94% (150.000 por recaudar) a 100%. Se invirtió el test que fijaba la regla vieja y se agregaron 4 tests del caso Daniel. D-04, SPEC §4.9 y §5.4, BUG-LEDGER, CHANGELOG y TEST-LOG actualizados.
- Desplegado: commit 8435c2b en `main`; Vercel registra el deploy de producción en success. Pendiente solo que el dueño mire la página de recaudación de agosto en la web (esperado: 100%); no se verificó desde aquí porque exige la clave de admin.
- Nota: `fechaBaja` se sigue guardando al dar de baja, pero ningún cálculo la lee; queda como dato histórico.

## 2026-09-07 — Limpieza de Yamillet/jamilet + contador de ocupación
- Hecho: se borraron **todos** los registros de dinero de Yamillet/jamilet (fichas duplicadas,
  `PagoMensual` y `Abono`) porque un reingreso con `fechaEntrada` de principios de año disparó el
  backfill (D-01) y duplicó su historial, inflando la recaudación. Verificado: 0 fichas, 0 pagos y
  0 abonos huérfanos. Benjamín (#24) coincide por nombre pero **no** es ella: no se tocó.
  Además, contador "X de N ocupadas · M libres" en la pantalla principal (commit 4e650ec, deploy Ready).
- Aprendido (candidato a regla): reingresar a alguien que ya estuvo debe hacerse con
  `fechaEntrada` del **mes en curso**; una fecha pasada re-dispara el backfill y vuelve a inflar la plata.
- Pendiente: reingresar a Yamillet en 1-4 con entrada de este mes; botón que borre **solo** los
  registros contables de una persona (sin darla de baja ni borrar la ficha).
- Nota: el respaldo previo al borrado quedó en una ruta temporal fuera del repo (contiene datos
  personales, por eso no se versiona) y **no es permanente**.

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

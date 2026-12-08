# Decisiones de negocio — comportamientos INTENCIONALES

**Última actualización:** 2026-10-07
**Fuente de verdad:** `docs/BRD.md` · complementa reglas RN con el criterio del dueño.

> **Para auditorías (humanas o de agentes):** los comportamientos de este documento
> **NO son bugs**. Fueron confirmados por el dueño del negocio. Se ven "raros" desde el
> código, pero responden a cómo opera realmente la hostal. Antes de marcar cualquiera de
> estos como defecto, leer aquí el porqué. Si algo parece contradecir una regla RN,
> este documento manda para estos casos puntuales.

---

## D-01 · Backfill de meses pasados al registrar un arrendatario antiguo

**Qué hace:** al crear un arrendatario cuya **fecha de entrada es de un mes anterior** al
actual, el sistema confirma automáticamente un `PagoMensual` (por el monto acordado) para
cada mes intermedio entre la entrada y hoy.

**Por qué es intencional:** la hostal ya operaba **antes** de existir la app. Registrar a
gente que ya vivía ahí implica dar por pagados los meses que efectivamente ya pagaron; si
no, aparecerían como deudores falsos apenas se los ingresa.

**Dónde:** `lib/negocio/alta.ts` (`mesesBackfill`, `planAlta`; tests en `lib/negocio/alta.test.ts`) y
`app/api/arrendatarios/route.ts` (ejecuta el plan en la transacción).
Relacionado con `RN-015` (declaración del primer mes al dar de alta) y con D-09: cuando hay meses
que rellenar, el abono parcial no es opción (el primer mes se registra como pago completo).

---

## D-02 · La penalización de prórroga permanente se salda sola

**Qué hace:** cuando un arrendatario **queda al día** (al confirmar los pagos que cubren su
deuda, o al abrir su ficha sin deuda vencida), las prórrogas permanentes con
`penalizacionPagada = false` pasan a `true` automáticamente.

**Por qué es intencional:** la multa de prórroga **no es bloqueante** para seguir pagando el
arriendo (`RN-006`: penalización y pago mensual son registros independientes). Una vez que
la persona se pone al día, arrastrar la marca de multa pendiente sólo genera cajas de deuda
fantasma. La decisión es que ponerse al día cancela la multa.

**Dónde:** `app/api/pagos-mensuales/route.ts:157-183` (`autoSaldarProrrogas`) y
`app/(dashboard)/arrendatarios/[id]/page.tsx` (auto-saldo al render si no hay deuda vencida).

**Consecuencia esperada (tampoco es bug):** como el ancla del cálculo de multa es "la última
prórroga permanente **pagada**" (`SPEC.md` §5.2), auto-saldar mueve el ancla. Esto es parte
del diseño, no un efecto colateral no deseado.

---

## D-03 · Baja con abono parcial: cierre FIFO al mes impago más antiguo

**Qué hace:** al dar de baja a alguien que dejó dinero abonado sin confirmar, el sistema crea
**un solo** `PagoMensual` de cierre, con el **total realmente abonado del ciclo**, sobre el
**mes impago más antiguo** (FIFO). Los demás meses que quedaran debiendo **no se registran**
(no se les crea PagoMensual).

**Por qué es intencional:** si abonó 80.000 de 150.000 y se va, el pago final son esos 80.000
—lo que de verdad entró—, no el monto teórico. Esos 80.000 caen en el mes más viejo que
adeudaba. Lo que no alcanzó a pagar simplemente no se cobra: se fue.

**Dónde:** `app/api/arrendatarios/[id]/route.ts:245-274` (`cierreBaja` sobre `impagos[0]`).

---

## D-04 · Recaudación de una baja: lo que pagó cuenta, lo que no pagó no se espera

**Qué hace:** en el dashboard de recaudación, para un arrendatario de baja:
- Un mes ya confirmado (`PagoMensual`) **siempre cuenta**, aunque esté de baja: es plata
  recibida y no puede desaparecer del histórico.
- El mes de cierre de la baja vale **lo realmente recibido** (el cierre de D-03), no el monto
  teórico: si cerró en 80.000, lo esperado de ese mes baja a 80.000 (pendiente 0).
- **Todo mes sin pago no se espera**, sea anterior o posterior a la salida: se da de baja a
  quien dejó de pagar y esa plata no va a volver. Sale de "falta por recaudar" y del porcentaje
  de ese mes, aunque el mes ya haya pasado.

**Por qué:** decisión del dueño (2026-09-29), a partir de Daniel: pagó enero-julio, no pagó
agosto ni septiembre y se dio de baja el 18-sep. Septiembre ya no se esperaba (mes de la baja),
pero agosto seguía en "falta pagar" (150.000, 94%) para siempre, aunque ese cobro no iba a
llegar. Hasta esa fecha la regla era "sin pago, del mes de salida en adelante": los meses
impagos **anteriores** a la baja seguían esperándose como deuda real. La regla nueva coincide
con D-03: lo que no alcanzó a pagar simplemente no se cobra. (Bug B-004.)

**El cálculo ya no mira la fecha de la baja.** Como todo mes sin pago de una baja se excluye,
la fecha de salida no interviene: el día en que se presiona "dar de baja" no cambia la
contabilidad (B-001, 2026-07-19) y editar una baja meses después no puede revivir deuda.
`fechaBaja` se sigue guardando una sola vez al dar de baja (es la fecha real de salida), pero
ningún cálculo de recaudación la lee.

**Lo que NO cambia:** la deuda de los arrendatarios **activos** (sigue esperándose) y los meses
con `PagoMensual` de una baja (siguen contando enteros).

**Dónde:** `lib/negocio/recaudacion.ts:computarRecaudacion` · tests en
`lib/negocio/recaudacion.test.ts` (caso Daniel) · `fechaBaja` la fija
`arrendatarios/[id]/route.ts:301-306`.

---

## D-05 · Un abono se corrige editándolo o eliminándolo

**Qué hace:** un `Abono` mal ingresado se puede **editar** (`PUT /api/abonos/[id]`) o
**eliminar** (`DELETE /api/abonos/[id]`).

**Por qué es intencional:** es el mecanismo de corrección de un error de tipeo. Lo que **no**
se elimina es un `PagoMensual` (la confirmación de un mes) — para eso no hay endpoint de
borrado, solo edición (`CB-006`). La antigua redacción de `RN-013` ("los abonos no se pueden
eliminar") quedó obsoleta con el modelo Abono + PagoMensual y fue corregida.

**Dónde:** `app/api/abonos/[id]/route.ts:90-106` (`DELETE`). Regla: `RN-013` (actualizada).

---

## D-06 · `fechaAbono` es informativa: el ciclo se corta por `createdAt`

**Qué hace:** el campo "fecha del abono" (`fechaAbono`) sirve para mostrar y ordenar cuándo se
recibió el dinero. La lógica de **a qué ciclo pertenece** un abono usa `createdAt` (el momento
en que se registró en el sistema), no `fechaAbono`.

**Por qué NO es bug:** en el uso normal ambos coinciden. Para que `fechaAbono` "regalara" un
mes haría falta una secuencia rebuscada que no ocurre en la operación real. Queda anotado como
**posible mejora opcional** (hacer que `fechaAbono` maneje el ciclo), no como defecto.

**Dónde:** `lib/negocio/abonos.ts:abonosDelCiclo` (corta por `createdAt`). Reglas `RN-011`,
`RN-017`, `RN-018`.

**Nota (2026-10-06, B-006):** el corte es estricto, así que en el alta el abono inicial y la
confirmación del mes de entrada se guardan con un mismo instante (`createdAt === confirmadoEn`)
y ese abono queda fuera del ciclo siguiente. Antes `confirmadoEn` se fechaba a las 12:00 UTC del
día de entrada y el abono, registrado más tarde, volvía a contar («+ Abono» rechazaba con «Ya hay
$150.000 disponibles…»). Ver `docs/DECISION-LEDGER.md` DT-006.

---

## D-07 · La fecha de entrada se puede EDITAR, solo para corregir un error de registro

**Qué hace:** el PUT de arrendatario y el formulario de edición permiten cambiar `fechaEntrada`
(con una advertencia visible), y hay lógica dedicada para retroceder la fecha y recalcular los
meses impagos.

**Por qué es intencional:** `RN-002` la llamaba "inmutable", pero en la operación real se
necesita corregir un registro mal hecho (mismo espíritu que corregir un tipeo de monto, ver
[[decisiones-negocio#D-05]]). El dueño lo confirmó (2026-07-21): editable **solo para corregir**,
no para "correr" la historia por conveniencia. `RN-002` se ablandó en el BRD para reflejarlo.

**Dónde:** `app/api/arrendatarios/[id]/route.ts:293`; `components/arrendatarios/EditarDatosPagoForm.tsx:294-304`.

---

## D-08 · El cupo de abonos es DINÁMICO (crece con los meses debidos)

**Qué hace:** el tope para acumular abonos sin confirmar no es un mes, sino
`monto × max(1, mesesImpagos)`. Si alguien debe 3 meses, el sistema acepta abonos por hasta 3×
el arriendo antes de rechazar.

**Por qué es intencional:** si una persona debe varios meses, tiene que poder abonar hasta
ponerse al día con todos. El dueño lo confirmó (2026-07-21). Calza con el pago FIFO multi-mes
de `pagos-mensuales`. El BRD y el SPEC decían "tope = un mes"; se corrigieron.

**Dónde:** `app/api/abonos/route.ts:57`; `app/api/abonos/[id]/route.ts:49`. Regla `RN-017`.

---

## D-09 · Abono parcial al dar de alta: se guarda lo recibido y el mes queda SIN confirmar

**Qué hace:** al registrar un arrendatario con «Abono parcial recibido» (por ejemplo 100.000 de
un arriendo de 150.000), el sistema crea **solo** el `Abono` de 100.000. No crea ningún
`PagoMensual` del mes de entrada. La ficha muestra «$100.000 / $150.000» y el botón gris
«Pagar con abono» (bloqueado: los abonos aún no alcanzan); el mes se cierra como cualquier ciclo:
«+ Abono» de 50.000 y el mismo botón, ya verde (RN-018). Con «Pago completo recibido» todo sigue
igual: abono por el arriendo, mes de entrada confirmado y backfill D-01.

**Por qué:** decisión del dueño (2026-10-05): «se marca en rojo y no queda como pagado, queda
como abonado». Hasta ese día el alta confirmaba el mes de entrada con el monto parcial (bug
B-005): semáforo verde, recaudación al 100 % por la foto de 100.000 y «✓ Mes pagado»; los 50.000
que faltaban desaparecían. Es lo que exige CA-002 («el mes queda sin confirmar») y lo que CLAUDE.md
§2 fija: el semáforo no tiene estado «parcial».

**Consecuencias esperadas (no son bug):**
- Si el día de pago es el día de entrada, la habitación queda en **rojo ese mismo día** (DA-010:
  «vence hoy» = vencido) y a la mañana siguiente llega **un** aviso push «Venció el plazo de pago»
  (RN-019/RN-020). El dueño no lo objetó; si lo quiere quitar, es cambiar `<` por `<=` en
  `lib/negocio/avisos.ts` y RN-020.
- En recaudación el mes de entrada aparece pendiente por el arriendo completo hasta que se
  confirme (DT-003: los abonos no cuentan hasta cerrar el mes).
- El parcial **no está disponible en un registro histórico** (fecha de entrada en un mes anterior
  con meses que D-01 rellenaría): el backfill confirmaría los meses siguientes y el mes de entrada
  quedaría abierto detrás, en verde («pagado» gana sobre deuda histórica) y sin botón para cerrarlo
  hasta el mes siguiente. El formulario deshabilita la opción; el API responde 400.
- La opción «Sin pago inicial» no vuelve: el dueño la quitó el 2026-05-18 (commit 8c4b125) y lo
  reafirmó el 2026-10-05 («el primer pago es prerrequisito, lo cual es correcto»).

**Relación con la decisión del 2026-07-19** («Abono parcial al dar de alta guarda el monto parcial
recibido, no lo marca como pago completo»): sigue vigente y esta decisión la completa. Lo que el
dueño confirmó entonces fue el **monto** (se guarda 100.000, no 150.000); eso se mantiene. Lo que
aquella confirmación no cubría era si el **mes** debía quedar confirmado; el código lo confirmaba
con la foto de 100.000 (B-005). Desde D-09 el mes queda abierto. Cambio visible: la ficha ya no
lista «Octubre $100.000» en «Pagos confirmados»; muestra la barra y el mes se confirma al completar.

**Nota (2026-10-06, nombre del botón):** el gris decía «Abonado $100.000 · faltan $50.000»; el dueño
lo pidió más corto y pasó a «Pagar con abono», el mismo nombre del botón verde (con abonos
registrados se llama así; sin abonos sigue «Confirmar pago»). Los montos ya salen en la barra de la
ficha. Antes el verde decía «Pagar con créditos».

**Dónde:** `lib/validaciones/alta.ts` (`validarPrimerPago`), `lib/negocio/alta.ts` (`planAlta`),
`app/api/arrendatarios/route.ts`, `components/arrendatarios/ArrendatarioForm.tsx`,
`components/pagos/PagarMesButton.tsx`. Reglas `RN-015`, `RN-018`; criterios `CA-002`, `CA-008`.

---

## D-10 · El compromiso de pago es la prórroga temporal, y avisa el MISMO día

**Qué hace:** cuando hay una prórroga **temporal** (por ejemplo «se comprometió a pagar el 20»), el
cron diario de avisos manda al iPhone una notificación «Compromiso de pago» el día de esa fecha,
solo si el mes de la fecha sigue sin pago confirmado. Una sola vez por prórroga. Si la persona ya
pagó, no llega nada. Si cambia la fecha (otra prórroga temporal del mismo mes), solo cuenta la última.

**Por qué:** pedido del dueño (2026-10-07): programar una notificación en el iPhone porque «la
persona se comprometió a pagar el día 20 de este mes». Se propuso reutilizar la prórroga temporal
en vez de crear una pantalla nueva y avisar el mismo día de la fecha; el dueño respondió «puedes
implementar».

**Consecuencias esperadas (no son bug):**
- La prórroga temporal **sigue sin mover el rojo ni el aviso «Venció el plazo»** (RN-020). Una persona
  con día de pago 5 y compromiso el 20 recibe el aviso de vencimiento el 5 y, si sigue sin pagar, el de
  compromiso el 20: son dos avisos distintos a propósito.
- Llega por la mañana (el mismo cron de las 12:00 UTC, sin hora exacta). Si el compromiso se registra el
  mismo día, después de que ya corrió el cron, el aviso sale al día siguiente (margen de 2 días, CB-012).
- NO existe un aviso «el día siguiente, si no pagó»: se puede sumar si el dueño lo pide.
- Sin dispositivos registrados no se envía ni se guarda nada (CB-010).
- **La fecha define el mes:** si se da plazo hasta el 2 de noviembre para pagar octubre, el aviso mira
  NOVIEMBRE (CB-016). Es la regla de toda la app (una prórroga temporal pertenece al mes de su fecha);
  si molesta, registrar el compromiso dentro del mes que se debe.
- Si la fecha comprometida coincide con el día de pago normal, el mismo día pueden llegar el aviso de
  vencimiento y el de compromiso: son dos avisos distintos a propósito.
- Una prórroga **permanente** registrada después reemplaza al compromiso, sea cual sea el mes de su fecha.
- `nuevaFechaPago` debe guardarse a mediodía (así lo hace `POST /api/prorrogas`): una fecha guardada a
  medianoche UTC se leería un día antes en Chile (el mismo cuidado que `fechaEntrada`).
- Si el aviso de vencimiento lanza una excepción ese día, el de compromiso no corre; se reintenta al día
  siguiente, dentro del margen de 2 días.

**Dónde:** `lib/negocio/avisos.ts` (`compromisosDePagoRecientes`, `construirAvisoCompromiso`),
`lib/push/cron.ts` (`enviarAvisosDeCompromiso`), `app/api/push/cron/route.ts`, tabla `AvisoCompromiso`.
Regla `RN-022`; criterio `CA-009`; decisión técnica `DT-007`.

---

## D-11 · Lo que sobra al pagar un mes queda como abono del mes siguiente

**Qué hace:** al pagar un mes con abonos («Pagar con abono»), el sistema descuenta el arriendo de
ese mes y lo que sobra **sigue como abono** del mes siguiente. El mes siguiente queda en rojo
(abonado, no pagado, D-09) hasta que el crédito alcance su arriendo, y solo se puede pagar desde su
día de pago, nunca antes.

**Por qué:** decisión del dueño (2026-12-05): «si yo registro 110 en abono y luego en el siguiente
mes registro 150, que a esos 150 se completan el mes pasado, que le faltaban 40, y permiten pagar el
mes pasado, pero el mes presente sigue quedando con una diferencia o falta de dinero» y «como solo se
completó uno, se puede pagar solo uno». Sobre pagar antes de tiempo (2026-12-01): el sistema no debe
dejar pagar un mes que aún no vence. Hasta el 2026-12-05 el ciclo se cortaba en cada pago y el
sobrante se perdía sin aviso (B-008: 130.000 de la hab 2-3 el 2026-12-01).

**Consecuencias esperadas (no son bug):**
- Registrar de una vez la deuda y el arriendo siguiente ya no pierde plata: lo que no paga la deuda
  queda como abono del mes siguiente.
- «Abonos recibidos» en la ficha puede incluir plata registrada antes del último pago (el sobrante).
- La recaudación sigue contando meses pagados (`PagoMensual`), no abonos. Si el abono debe contar en
  la recaudación antes de completar el mes («es dinero contable», el dueño, 2026-12-05), es otra
  decisión: pendiente al 2026-12-05.

**Dónde:** `lib/negocio/abonos.ts` (`creditoDisponible`), usado por la ficha, «+ Abono», registrar y
editar abono, `POST /api/pagos-mensuales` y el cierre por baja. Regla `RN-018`; bug `B-008`.

---

## D-12 · Una prórroga deja de estar vigente sola, se puede anular y queda en el historial

**Qué hace:** la página de prórrogas separa las **vigentes** del **historial**. Una prórroga temporal deja de estar vigente cuando se paga el mes de su fecha, cuando se registra otra que la reemplaza, cuando llega su fecha sin pago (al día siguiente, aunque no se registre otra) o cuando el administrador la **anula**. Ninguna se borra: todas quedan en el historial con el motivo. La grilla cambia el punto amarillo por un círculo violeta con el día prometido, que desaparece solo cuando la prórroga deja de estar vigente.

**Por qué:** pedido del dueño (2026-12-05): «no tengo cómo eliminar la prórroga… podemos habilitar en la misma página de prórrogas un historial», «ese punto yo pienso que debe desaparecer en algún momento» y «hay que escoger un color mejor porque no se percibe bien la prórroga». Su regla: «si se paga el mes, la prórroga… queda sin efecto, pero queda el historial. Y pasa que si él no cumple, yo tengo que ingresar una nueva prórroga con la fecha de pago». La otra mitad (qué pasa si llega la fecha, no paga y no se registra otra: pasa sola al historial y el círculo se va) y «Anular» (la saca de vigentes y la deja en el historial) se le propusieron el mismo día y respondió «Claro». El 2026-12-08, ya en producción, pidió la forma: «donde dice prórroga 15 me gustaría que fuera un círculo».

**Consecuencias esperadas (no son bug):**
- «Mes pagado» se decide por el mes de la FECHA de la prórroga, igual que el aviso de compromiso (CB-016). Si se da plazo hasta el 2 de noviembre para pagar octubre, pagar octubre no la cierra; pagar noviembre sí, y si no, al día 3 pasa a «No pagó en la fecha». Para evitarlo, registrar el compromiso dentro del mes que se debe.
- Una prórroga que pasó a «No pagó en la fecha» cambia a «Mes pagado» si ese mes se paga después: el historial muestra la fecha prometida y el día en que se registró el pago, y con eso se ve que fue tarde.
- Anular no se deshace. Si se anuló por error, se registra una prórroga nueva.
- Una prórroga anulada no cuenta para nada: si había reemplazado a otra anterior del mismo mes, la anterior vuelve a regir (CB-018).
- La prórroga permanente no se anula: cambió el día de pago y tiene multa, y anularla exigiría recalcular ambos.

**Dónde:** `lib/negocio/estado-prorroga.ts` (`estadoProrroga`, `prorrogaQueLaReemplaza`, `prorrogaVigente`), `app/(dashboard)/prorrogas/page.tsx`, `components/habitaciones/HabitacionGrid.tsx` y `HabitacionCard.tsx`, `PATCH /api/prorrogas/[id]/anular`, y el filtro de anuladas en el aviso push, el cron de WhatsApp, `GET /api/habitaciones` y `GET /api/arrendatarios/[id]`. Reglas `RN-022`, `RN-023`; casos `CB-017`, `CB-018`; criterio `CA-010`.

---

*Este documento nació de una auditoría orquestada (2026-07-19) y creció con la auditoría de
documentación (2026-07-21). Varios de estos puntos fueron marcados como "bug" por una auditoría
y el dueño los confirmó como intencionales. Se escriben aquí para no volver a pagar ese análisis
ni re-marcarlos.*

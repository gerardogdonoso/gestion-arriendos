# Decisiones de negocio — comportamientos INTENCIONALES

**Última actualización:** 2026-09-29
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

**Dónde:** `app/api/arrendatarios/route.ts:204-243` (bloque "Backfill automático").
Relacionado con `RN-015` (declaración del primer mes al dar de alta).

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

*Este documento nació de una auditoría orquestada (2026-07-19) y creció con la auditoría de
documentación (2026-07-21). Varios de estos puntos fueron marcados como "bug" por una auditoría
y el dueño los confirmó como intencionales. Se escriben aquí para no volver a pagar ese análisis
ni re-marcarlos.*

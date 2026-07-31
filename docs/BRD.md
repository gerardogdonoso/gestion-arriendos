# BRD — App de Gestión de Arriendos v1.0

**Fecha original:** 2026-04-29
**Última actualización:** 2026-05-31
**Estado:** Aprobado
**Versión:** 1.1 — Actualización post-implementación (modelo Abono + PagoMensual)

> **Antes de auditar o marcar un "bug":** varios comportamientos que se ven raros desde el
> código son **decisiones de negocio intencionales** (backfill de meses antiguos, la multa de
> prórroga que se salda sola, el cierre de baja por lo realmente abonado, borrar un abono como
> corrección). Están documentados con su porqué en **[`docs/decisiones_negocio.md`](decisiones_negocio.md)**.

---

## §1. Objetivo de negocio

- `[OB-001]` Reducir la pérdida de dinero y los conflictos con arrendatarios causados por falta de claridad en fechas de pago, prórrogas y deudas, mediante un registro centralizado con alertas automáticas.

---

## §2. Alcance

### Dentro del alcance

- `[AL-001]` Gestión de arrendatarios (alta, baja, cambio de habitación)
- `[AL-002]` Registro de abonos (dinero recibido: fecha + monto) y confirmación mensual del pago con semáforo de estado
- `[AL-003]` Gestión de prórrogas temporal y permanente
- `[AL-004]` Cálculo y registro de penalización por prórroga permanente
- `[AL-005]` Alertas automáticas vía WhatsApp Meta API al administrador y al arrendatario
- `[AL-006]` Vista general con semáforo + vista detalle por arrendatario
- `[AL-007]` Dashboard de recaudación mensual y anual
- `[AL-008]` Diseño mobile-first, funciona también en escritorio

### Fuera del alcance (V1)

- `[AL-F-001]` Inventario de habitaciones
- `[AL-F-002]` Contratos de arriendo
- `[AL-F-003]` Comprobantes de pago
- `[AL-F-004]` Acceso para arrendatarios
- `[AL-F-005]` Arquitectura multi-cliente / multi-administrador

---

## §3. Actores

- `[AC-001]` **Administrador** — único usuario de la app
- `[AC-002]` **Arrendatario** — no usa la app, solo recibe alertas WhatsApp

---

## §4. Procesos

### Flujos principales

- `[PR-001]` Ingresar arrendatario: nombre, teléfono, habitación, monto, fecha de entrada, fecha de pago
- `[PR-002]` Registrar pago: manual, pago completo o abono parcial con fecha
- `[PR-003]` Registrar prórroga: elegir temporal o permanente, nueva fecha, calcular penalización si es permanente
- `[PR-004]` Dar de baja arrendatario: marcar "se fue", archivar datos, habitación queda disponible
- `[PR-005]` Alerta automática WhatsApp: 1 día antes de fecha de pago vigente
- `[PR-006]` Ver recaudación: total año + desglose mensual (recaudado + falta por recaudar)
- `[PR-007]` Vista general: grilla de 20 habitaciones con semáforo de estado
- `[PR-008]` Vista detalle: días restantes, abonos, deudas, monto, fechas del arrendatario

### Flujos alternativos

- `[PR-ALT-001]` Abono parcial: registra monto + fecha de cada abono, acumula hasta completar
- `[PR-ALT-002]` Prórroga temporal: alerta vuelve a fecha original el mes siguiente
- `[PR-ALT-003]` Prórroga permanente: nueva fecha estable + penalización por los días de deferimiento respecto al vencimiento vigente (RN-004)
- `[PR-ALT-004]` Cambio de habitación: todos los datos viajan con el arrendatario, administrador define nuevo monto

---

## §5. Reglas de negocio

- `[RN-001]` Una habitación solo puede tener un arrendatario activo a la vez
- `[RN-002]` La fecha de entrada original no cambia por prórrogas (ni temporal ni permanente). **Sí** puede editarse manualmente **solo para corregir un error de registro** (con advertencia en la UI), no como cambio de rutina. Ver `docs/decisiones_negocio.md` D-07.
- `[RN-003]` La fecha de salida se calcula siempre desde la fecha de entrada original
- `[RN-004]` Penalización por prórroga permanente: `monto mensual ÷ 30 × díasDeAtraso`. La implementación, signaturas y casos de borde están en `SPEC.md` §5.2 — **fuente única**. Resumen ejecutivo:
  - **Días de atraso (deferimiento)** = `max(0, nuevaFechaPago − vencimientoDelCicloActual)`, donde el vencimiento vigente es el día-ancla proyectado al mes de hoy (`anclaEnMesDe(ancla, hoy)` en el código). **No** son días desde la fecha de entrada.
  - **Ancla** = `nuevaFechaPago` de la última prórroga permanente con `penalizacionPagada = true`; si no existe ninguna, se deriva de `fechaEntrada` + `fechaPagoOrig` (primer vencimiento ≥ entrada).
  - Las prórrogas **temporales** no afectan el ancla.
  - Una vez existe al menos una prórroga permanente pagada, `fechaEntrada` pasa a ser sólo dato histórico (el ancla la reemplaza).
  - Si días de atraso ≤ 0, multa = $0.
  - Tests que documentan los escenarios: `lib/negocio/penalizacion.test.ts` (el conteo se obtiene con `npm test`, no se fija aquí).
- `[RN-005]` La penalización aplica solo al registrar prórroga permanente, no en temporal
- `[RN-006]` Penalización y pago mensual son registros independientes — la deuda no bloquea ni incrementa el pago mensual
- `[RN-007]` El historial de pagos pertenece al arrendatario — viaja con él si cambia de habitación
- `[RN-008]` Cambio de monto aplica desde ese mes en adelante; historial previo conserva montos originales
- `[RN-009]` La alerta se envía 1 día antes de la fecha de pago vigente (prórroga si aplica, original si no)
- `[RN-010]` Al cambiar de habitación: todos los datos viajan con el arrendatario. El sistema bloquea la asignación si la habitación destino está ocupada. El monto lo define el administrador en el momento del cambio
- `[RN-011]` Los abonos **no tienen mes de destino** — solo registran fecha (cuándo se recibió el dinero) y monto. Se permite registrar con fecha retroactiva (RN-012). El ciclo determina a qué mes "pertenecen" (ver RN-018).
- `[RN-012]` Los abonos pueden registrarse con fecha retroactiva.
- `[RN-013]` Un **abono** mal ingresado se puede **editar o eliminar** (`PUT`/`DELETE /api/abonos/[id]`) — es el mecanismo de corrección de un dato erróneo. Lo que **no se elimina** es un **`PagoMensual`** (la confirmación de un mes): esos solo se editan (no hay endpoint de borrado). Ver `docs/decisiones_negocio.md`.
- `[RN-014]` Las alertas se envían por separado a cada arrendatario — no se agrupan ni mezclan.
- `[RN-015]` Al registrar un arrendatario, el administrador puede declarar el estado del primer mes: pago completo recibido (default — el primer mes suele cobrarse por adelantado), abono parcial recibido (especificando el monto), o pendiente de pago. El abono se registra en la misma transacción que la creación del arrendatario.
- `[RN-016]` La penalización por prórroga permanente es irreversible una vez marcada como pagada. No se puede deshacer el pago de una penalización.
- `[RN-017]` **Cap de ciclo**: el sistema rechaza un abono si `creditoCiclo + montoNuevo > cupo`, donde el **cupo es dinámico** = `monto × max(1, mesesImpagos)` — crece con los meses debidos para permitir ponerse al día con varios meses a la vez. `creditoCiclo` = suma de abonos registrados **después** de la última confirmación de mes. Implementado en `lib/negocio/abonos.ts:abonosDelCiclo` + `app/api/abonos/route.ts`. Ver `docs/decisiones_negocio.md` D-08.
- `[RN-018]` **Modelo de ciclo**: los abonos se acumulan hasta cubrir el monto mensual → el admin confirma el mes (crea un `PagoMensual`) → el ciclo se reinicia. `abonosDelCiclo` solo cuenta abonos registrados después del último `PagoMensual.confirmadoEn`. Si no hay ningún `PagoMensual`, todos los abonos son del ciclo. La confirmación del mes es **siempre manual** — el admin decide cuándo cerrar el ciclo.

---

## §6. Datos

### Arrendatario

- `[DA-001]` Nombre completo
- `[DA-002]` Número de teléfono (WhatsApp)
- `[DA-003]` Número de habitación asignada
- `[DA-004]` Fecha de entrada original (editable solo para corregir un error de registro — RN-002)
- `[DA-005]` Fecha de pago vigente (puede cambiar por prórroga permanente)
- `[DA-006]` Monto mensual acordado (puede cambiar, aplica desde el mes del cambio)
- `[DA-007]` Estado: activo / dado de baja

### Abono (dinero recibido)

- `[DA-008]` Fecha en que se recibió el abono (`fechaAbono`, permite retroactiva)
- `[DA-009]` Monto del abono

### PagoMensual (confirmación del mes)

- `[DA-008b]` Mes y año confirmados (`mes`, `anio`)
- `[DA-008c]` Monto acordado ese mes (`monto`)
- `[DA-008d]` Fecha y hora de confirmación (`confirmadoEn`) — actúa como corte de ciclo para `abonosDelCiclo`
- Restricción de unicidad: `(arrendatarioId, mes, anio)` — un solo PagoMensual por arrendatario por mes

### Semáforo

- `[DA-010]` **Estado semáforo** — 4 estados deterministas (alineados con `lib/negocio/semaforo.ts` y `types/index.ts`):

  | Color | String en código | Condición exacta |
  |---|---|---|
  | 🟢 Verde | `"pagado"` | Existe `PagoMensual` confirmado para ese mes |
  | 🟢 Verde | `"al_dia"` | Sin `PagoMensual`, pero faltan **más de 2 días** para el vencimiento |
  | 🟡 Amarillo | `"pendiente"` | Sin `PagoMensual` y faltan **2 días o menos** para vencer |
  | 🔴 Rojo | `"vencido"` | Sin `PagoMensual` y ya venció (`hoyChile >= díaDePagoVigente`), o hay deuda histórica |

  **Notas para implementadores**:
  - El estado `"parcial"` **no existe** en el código desde v1.1. Fue reemplazado por `"pendiente"`.
  - El progreso de abonos (barra $X/$Y) se muestra en el detalle del arrendatario — no afecta el semáforo de la grilla.
  - La comparación de fechas se hace en TZ `America/Santiago` (Vercel corre en UTC). Ver `lib/negocio/semaforo.ts:ymdEnChile()`.

### Prórrogas

- `[DA-011]` Tipo: temporal o permanente
- `[DA-012]` Nueva fecha de pago (fecha calendario completa, DateTime)
- `[DA-013]` Deuda de penalización calculada (si es permanente)

### Recaudación

- `[DA-014]` Total recaudado en el año en curso
- `[DA-015]` Total recaudado en el mes actual
- `[DA-016]` Total pendiente por recaudar en el mes actual

---

## §7. Casos borde

- `[CB-001]` Abono registrado con fecha retroactiva → permitido (RN-012)
- `[CB-002]` ~~Abono en mes futuro~~ — eliminado: el abono no tiene "mes de destino". El cap del ciclo (RN-017) impide exceder el monto mensual.
- `[CB-003]` Mes termina sin pago ni prórroga registrada → alerta al administrador
- `[CB-004]` Estado "fecha de pago vencida" visible — resolución manual, no bloquea otras funciones
- `[CB-005]` Dos arrendatarios con misma fecha de pago → alertas enviadas por separado
- `[CB-006]` Intento de eliminar un **pago mensual confirmado** (`PagoMensual`) → bloqueado; solo se permite editar. Un **abono** sí se puede eliminar: es corrección de dato (RN-013).
- `[CB-007]` Intento de asignar habitación ocupada → bloqueado hasta dar de baja al ocupante actual
- `[CB-008]` Habitación vacía por meses → aparece como disponible sin indicador especial

---

## §8. Criterios de éxito

- `[CE-001]` El administrador puede ver el estado de pago (🟢/🟡/🔴) de las 20 habitaciones en una sola pantalla, sin necesidad de navegar a otra vista.
- `[CE-002]` Las alertas de cobro llegan al administrador y al arrendatario 1 día antes de la fecha de pago vigente, sin acción manual del administrador.
- `[CE-003]` El sistema muestra la fecha de pago vigente y el estado de prórroga activa de cada arrendatario, y emite alerta al administrador antes de cada fecha de cobro.
- `[CE-004]` El administrador puede ver cuánto ha recaudado en el mes y en el año.
- `[CE-005]` El administrador puede mostrar al arrendatario la fecha de entrada original, la fecha de pago vigente y el historial de abonos en cualquier momento desde la app.

---

## §9. Prioridades MoSCoW

> Todas las funciones son **Must** — deben estar disponibles desde la primera versión.

| Función | Prioridad |
|---------|-----------|
| Alertas automáticas de cobro | Must |
| Vista general con semáforo de pagos | Must |
| Registrar arrendatario y pagos | Must |
| Prórrogas temporal y permanente | Must |
| Cálculo de penalización por prórroga permanente | Must |
| Dashboard de recaudación mensual y anual | Must |
| Alerta de fin de mes sin pago registrado | Must |
| Cambio de habitación conservando historial | Must |

---

## §10. Restricciones

- `[RE-001]` V1 se despliega en hosting propio del administrador como web app
- `[RE-002]` Requiere conexión a internet para funcionar
- `[RE-003]` V1 está diseñada para un único administrador — no soporta uso simultáneo por administradores independientes con datos separados
- `[RE-004]` El administrador debe poder actualizar datos y configuración básica sin requerir asistencia técnica externa

---

## §11. Supuestos

- `[SA-001]` El administrador tiene hosting propio donde alojar la app
- `[SA-002]` La web app V1 valida el producto antes de invertir en una versión comercial distribuible
- `[SA-003]` El cliente objetivo futuro son administradores de hostales y propiedades de arriendo con los mismos problemas

---

## §12. Riesgos

- `[RG-001]` Pérdida de datos — riesgo crítico. Requiere respaldo periódico automático y capacidad de recuperación ante falla, dado que los registros de pago son la fuente de verdad del administrador.
- `[RG-002]` Canal de alertas — riesgo reducido usando Meta API oficial. Riesgo residual: cambios en políticas o costos de Meta podrían afectar el canal de alertas.
- `[RG-003]` Si la app no resulta intuitiva en celular, el administrador podría abandonarla y volver al Excel. Requiere validación de usabilidad en dispositivo móvil antes de dar el producto por listo.

---

## §13. Pendientes

> Ninguno — todos los ítems fueron resueltos durante el análisis.

---

## §14. Criterios de aceptación (Dado / Cuando / Entonces)

Cada CA tiene **método de verificación explícito** para que un agente o QA pueda validar sin ambigüedad.

- `[CA-001]` **Dado** que es 1 día antes de la fecha de pago de Alexander, **Cuando** el sistema ejecuta las alertas diarias, **Entonces** Alexander y el administrador reciben un mensaje automático con el recordatorio de pago.
  - **Verificación:** correr `GET /api/alertas/cron` con `hoy` simulado a `fechaPagoVig − 1 día`. Inspeccionar logs del cron handler (`app/api/alertas/cron/route.ts`): debe loggear 2 envíos (arrendatario + admin). Si hay `WHATSAPP_TOKEN` configurado, la API de Meta debe responder 200.

- `[CA-002]` **Dado** que Alexander abonó $100.000 de un arriendo de $150.000, **Cuando** el administrador registra el abono, **Entonces** el detalle del arrendatario muestra el progreso $100.000 / $150.000 y el mes queda **sin confirmar**. El semáforo NO usa "parcial": refleja la proximidad al vencimiento (ver DA-010).
  - **Verificación:** `POST /api/abonos` con `{ monto: 100000, ... }`. En `GET /api/arrendatarios/[id]`, `abonosDisponibles` refleja los $100.000 y no existe `PagoMensual` del mes hasta confirmarlo. El estado sale de `calcularEstadoPago` (ver `lib/negocio/semaforo.test.ts`).

- `[CA-003]` **Dado** que Alexander comunicó que su nueva fecha de pago será permanentemente el día 15 en vez del día 5, **Cuando** el administrador registra prórroga permanente, **Entonces** el sistema calcula la penalización por los 10 días corridos y la registra como deuda separada del pago mensual.
  - **Verificación:** `POST /api/prorrogas` con `{ tipo: "permanente", nuevaFechaPago: "<día 15>" }`. Confirmar en respuesta que `deudaPenalizacion === monto / 30 × 10`. Tests deterministas en `lib/negocio/penalizacion.test.ts` incluyen este caso.

- `[CA-004]` **Dado** que termina el mes sin que se haya registrado pago ni prórroga para una habitación, **Cuando** el sistema detecta la fecha de cierre de mes, **Entonces** el administrador recibe una alerta y la habitación aparece en estado "fecha de pago vencida".
  - **Verificación:** simular `hoy = fechaPagoVig + 1 día` sin pago registrado. Llamar `calcularEstadoPago(...)` debe retornar `"vencido"`. Cron de alertas (`/api/alertas/cron`) debe enviar 1 mensaje al admin. Habitación en `GET /api/habitaciones` aparece con `estadoPago: "vencido"`.

- `[CA-005]` **Dado** que el administrador intenta asignar un arrendatario a la habitación 7 que está ocupada, **Cuando** intenta confirmar la asignación, **Entonces** el sistema bloquea la acción e indica que debe dar de baja al ocupante actual primero.
  - **Verificación:** `POST /api/arrendatarios` con `{ piso: X, habitacion: 7 }` cuando ya existe un activo allí. Debe retornar HTTP 409 con error que contenga "ocupada" y "RN-001". Validador: `validarHabitacionDisponible` en `lib/validaciones/pagos.ts` (test verde en `lib/validaciones/pagos.test.ts`).

- `[CA-006]` **Dado** que el administrador abre el dashboard de recaudación en abril, **Cuando** carga la vista, **Entonces** ve el total recaudado en el año hasta abril y el desglose mensual con lo recaudado y lo pendiente de cada mes.
  - **Verificación:** `GET /api/recaudacion?anio=2026` retorna `{ totalAnual, meses: [{ mes, recaudado, pendiente, porcentaje }] }`. Para `mes=4` con un arrendatario que abonó parcial y otro completo, los totales deben sumar correctamente. Componente `RecaudacionDashboard` consume esta estructura.

---

## §15. Trazabilidad

| Objetivo | Procesos | Reglas | Criterios de aceptación |
|----------|----------|--------|------------------------|
| OB-001 | PR-001 a PR-008, PR-ALT-001 a PR-ALT-004 | RN-001 a RN-018 | CA-001 a CA-006 |

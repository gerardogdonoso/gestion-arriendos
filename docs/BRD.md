# BRD — App de Gestión de Arriendos v1.0

**Fecha original:** 2026-04-29
**Última actualización:** 2026-10-07
**Estado:** Aprobado
**Versión:** 1.5 — Prórrogas vigentes, historial y anulación (PR-012, RN-023, DA-020, CB-017, CB-018, CA-010) · v1.4: aviso de compromiso de pago (AL-010, RN-022, CA-009) · v1.3: alta con abono parcial (RN-015, CA-008) · v1.2: avisos push al celular (AL-009) · v1.1: modelo Abono + PagoMensual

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
- `[AL-009]` Aviso push al administrador: una notificación en su celular cuando vence el plazo de pago de un arrendatario (cuando su habitación pasa a rojo). Es un canal aparte del WhatsApp (AL-005) y no depende de él
- `[AL-010]` Aviso push de compromiso de pago: cuando una persona se comprometió a pagar un día (una prórroga temporal), una notificación en el celular del administrador ese día si el mes sigue sin pago confirmado. Complementa a AL-009 y tampoco depende de WhatsApp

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
- `[PR-009]` Aviso push de plazo vencido: una vez al día el sistema revisa qué plazos de pago vencieron sin pago confirmado y manda una notificación al celular del administrador por cada uno
- `[PR-010]` Activar los avisos en un dispositivo: el administrador abre `/avisos` desde la app instalada en la pantalla de inicio, toca «Activar avisos», acepta el permiso del teléfono y puede pedir un aviso de prueba
- `[PR-011]` Aviso push de compromiso de pago: una vez al día el sistema revisa las prórrogas temporales cuya fecha comprometida es hoy (o de los 2 días anteriores) y manda una notificación al celular del administrador por cada una cuyo mes sigue sin pago confirmado
- `[PR-012]` Ver prórrogas (`/prorrogas`): las vigentes, cada temporal con «Anular», y el historial de las demás con el motivo por el que dejaron de regir (RN-023)

### Flujos alternativos

- `[PR-ALT-001]` Abono parcial: registra monto + fecha de cada abono, acumula hasta completar
- `[PR-ALT-002]` Prórroga temporal: alerta vuelve a fecha original el mes siguiente. Además es el registro de «se comprometió a pagar ese día»: ese día el administrador recibe el aviso push de compromiso (PR-011, RN-022)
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
- `[RN-015]` Al registrar un arrendatario, el administrador declara el estado del primer mes: **pago completo recibido** (default — el primer mes suele cobrarse por adelantado: crea el abono por el arriendo y confirma el mes de entrada en la misma transacción) o **abono parcial recibido** (monto mayor que 0 y menor que el arriendo: crea **solo** el abono; el mes de entrada queda **sin confirmar** y se cierra como cualquier ciclo, con «+ Abono» y «Pagar con abono», RN-018). El abono parcial solo se admite cuando el mes de entrada es el último mes vencido (no hay meses posteriores que D-01 confirme automáticamente). La opción «pendiente de pago» se retiró el 2026-05-18 (commit 8c4b125): el primer pago es prerrequisito del alta. Ver `docs/decisiones_negocio.md` D-09.
- `[RN-016]` La penalización por prórroga permanente es irreversible una vez marcada como pagada. No se puede deshacer el pago de una penalización.
- `[RN-017]` **Cap de ciclo**: el sistema rechaza un abono si `creditoCiclo + montoNuevo > cupo`, donde el **cupo es dinámico** = `monto × max(1, mesesImpagos)` — crece con los meses debidos para permitir ponerse al día con varios meses a la vez. `creditoCiclo` = suma de abonos registrados **después** de la última confirmación de mes. Implementado en `lib/negocio/abonos.ts:abonosDelCiclo` + `app/api/abonos/route.ts`. Ver `docs/decisiones_negocio.md` D-08.
- `[RN-018]` **Modelo de ciclo**: los abonos se acumulan hasta cubrir el monto mensual → el admin confirma el mes (crea un `PagoMensual`) → el ciclo se reinicia, y **lo que sobra sigue como crédito del mes siguiente** (D-11). El crédito disponible (`creditoDisponible`) es lo que sobró de pagos anteriores más los abonos registrados después del último `PagoMensual.confirmadoEn`; si no hay ningún `PagoMensual`, son todos los abonos. El mes siguiente solo se paga desde su día de pago. La confirmación del mes es **siempre manual** — el admin decide cuándo cerrar el ciclo.
- `[RN-019]` El aviso push se envía **una sola vez por cada plazo de pago vencido sin pago** (por arrendatario y mes). No se repite mientras la persona siga debiendo. Si vence otro mes sin pago, se avisa de ese otro mes, aunque la persona ya estuviera en rojo por un mes anterior.
- `[RN-020]` "Vencido" es lo mismo que el rojo de la grilla (DA-010): llegó el día de pago vigente sin `PagoMensual` de ese mes, en hora de Chile; la prórroga temporal no lo mueve. El aviso solo cubre plazos que vencieron **hoy o en los 2 días anteriores** (por si una corrida falló): nunca avisa plazos antiguos, ni plazos que vencieron antes de que la persona entrara, ni a arrendatarios dados de baja. La prórroga temporal tampoco cambia este aviso: el compromiso de pago tiene el suyo (RN-022).
- `[RN-021]` Los avisos push van solo al administrador, a todos los dispositivos que registró, y son independientes de WhatsApp: no requieren que WhatsApp esté configurado. La notificación no lleva montos ni teléfono, porque se ve en la pantalla de bloqueo.
- `[RN-022]` **Compromiso de pago.** Una prórroga **temporal** es el compromiso de la persona de pagar ese día. El aviso push se envía **una sola vez por prórroga**, el día de la fecha comprometida (hora de Chile) o, si una corrida falló, dentro de los 2 días siguientes (mismo margen de RN-020), y **solo si el mes de esa fecha sigue sin `PagoMensual`**. No avisa a arrendatarios dados de baja, ni prórrogas permanentes, ni una prórroga **reemplazada**: la pisa otra posterior que sea permanente o temporal del mismo mes (gana la más reciente, igual que en el cron de WhatsApp; una anulada no pisa a ninguna), ni una prórroga **anulada** (RN-023). No mueve el rojo ni el aviso de vencimiento (RN-020): son dos avisos distintos. Rige RN-021 (solo al administrador, todos sus dispositivos, sin montos ni teléfono). Ver `docs/decisiones_negocio.md` D-10.
- `[RN-023]` **Vigencia de una prórroga.** Una prórroga temporal está **vigente** desde que se registra hasta su fecha (incluida, en hora de Chile) mientras el mes de esa fecha siga sin `PagoMensual` (CB-016), ninguna posterior la haya reemplazado (RN-022) y no esté anulada. Cuando deja de estar vigente pasa al **historial** con su motivo: **mes pagado** (se confirmó el mes de su fecha; se muestra el día en que se registró ese pago), **cambió la fecha** (otra posterior la reemplazó el mismo día de su fecha o antes), **no pagó en la fecha** (llegó la fecha sin pago: pasa sola al día siguiente si no se registró otra, o en el momento en que se registra la nueva después de esa fecha), **anulada** (se muestra el día en que se anuló) o **dado de baja** (la persona se fue con la prórroga sin resolver). Una permanente está vigente mientras su multa siga sin pagar; con la multa pagada pasa al historial y su día de pago sigue cambiado. Solo una temporal se puede **anular**: deja de avisar, no reemplaza a ninguna otra y queda en el historial; la anulación no se deshace (si fue un error, se registra una prórroga nueva). La grilla marca la prórroga vigente con un círculo violeta con el día prometido y lo quita solo cuando deja de estar vigente. Ver `docs/decisiones_negocio.md` D-12.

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
- `[DA-020]` Fecha de anulación (`anuladaEn`): vacía si la prórroga no se anuló (RN-023)

### Recaudación

- `[DA-014]` Total recaudado en el año en curso
- `[DA-015]` Total recaudado en el mes actual
- `[DA-016]` Total pendiente por recaudar en el mes actual

### Avisos push

- `[DA-017]` Dispositivo registrado para avisos: dirección del dispositivo (`endpoint`) y sus dos claves de cifrado. Un dispositivo = un registro
- `[DA-018]` Aviso de vencimiento enviado: arrendatario, mes, año y fecha de envío. Garantiza RN-019 (un solo aviso por plazo)
- `[DA-019]` Aviso de compromiso enviado: prórroga y fecha de envío (tabla `AvisoCompromiso`). Garantiza RN-022 (un solo aviso por prórroga)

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
- `[CB-009]` Un dispositivo deja de existir (desinstaló la app, quitó el permiso o cambió de teléfono): el servicio de notificaciones responde que ya no existe → se borra su registro y no se reintenta. El administrador debe reactivar los avisos desde `/avisos`
- `[CB-010]` No hay ningún dispositivo registrado: no se envía ni se guarda nada. Activar los avisos más tarde no dispara avisos de plazos ni de compromisos antiguos (RN-020, RN-022)
- `[CB-011]` Falla temporal del envío a todos los dispositivos: el plazo no queda marcado como avisado y se reintenta en la corrida siguiente mientras siga dentro de los 2 días de margen (RN-020)
- `[CB-012]` Se registra una prórroga temporal para el mismo día, después de que ya corrió el cron de la mañana → el aviso sale en la corrida del día siguiente (dentro del margen de RN-020) si el mes sigue sin pago; no se pierde ni se repite
- `[CB-013]` La persona cambia la fecha comprometida (se registra otra prórroga temporal del mismo mes) → solo cuenta la última; la fecha anterior ya no avisa (RN-022)
- `[CB-014]` La persona paga antes de la mañana de la fecha comprometida → no se avisa. Si paga después de que llegó el aviso, el aviso ya salió y no se retira
- `[CB-015]` Falla temporal del envío de un compromiso a todos los dispositivos: la prórroga no queda marcada como avisada y se reintenta en la corrida siguiente dentro del margen (igual que CB-011). Vale también si el fallo es una excepción (un dispositivo que lanza, o el borrado de uno caducado que falla): el aviso igual llega a los demás dispositivos y no queda reservado sin enviar
- `[CB-016]` La fecha comprometida cae en un mes distinto del que se debe (por ejemplo se da plazo hasta el 2 de noviembre para pagar octubre) → el aviso mira el mes de la FECHA (noviembre): sale si noviembre sigue sin pago, aunque la persona ya haya pagado octubre. Es la misma regla de la lista de prórrogas (una prórroga temporal pertenece al mes de su fecha). Si molesta, registrar el compromiso dentro del mes que se debe
- `[CB-017]` Llega la fecha de una prórroga temporal, el mes sigue sin pago y el administrador no registra otra → al día siguiente pasa sola al historial como «No pagó en la fecha» y el círculo violeta de la grilla desaparece. Si después se paga ese mes, el historial pasa a decir «Mes pagado» con el día en que se registró el pago, junto a la fecha que había prometido (RN-023)
- `[CB-018]` Se anula una prórroga temporal que había reemplazado a otra anterior del mismo mes → la anterior vuelve a regir como si la anulada no existiera: vuelve a «Vigentes» si su fecha no pasó, y su aviso de compromiso puede salir (RN-022, RN-023)

---

## §8. Criterios de éxito

- `[CE-001]` El administrador puede ver el estado de pago (🟢/🟡/🔴) de las 20 habitaciones en una sola pantalla, sin necesidad de navegar a otra vista.
- `[CE-002]` Las alertas de cobro llegan al administrador y al arrendatario 1 día antes de la fecha de pago vigente, sin acción manual del administrador.
- `[CE-003]` El sistema muestra la fecha de pago vigente y el estado de prórroga activa de cada arrendatario, y emite alerta al administrador antes de cada fecha de cobro.
- `[CE-004]` El administrador puede ver cuánto ha recaudado en el mes y en el año.
- `[CE-005]` El administrador puede mostrar al arrendatario la fecha de entrada original, la fecha de pago vigente y el historial de abonos en cualquier momento desde la app.
- `[CE-006]` El administrador recibe en su celular, sin abrir la app, una notificación cuando vence el plazo de pago de un arrendatario, una sola vez por plazo.
- `[CE-007]` El administrador recibe en su celular, el día en que una persona se comprometió a pagar, una notificación si el mes sigue sin pago confirmado, una sola vez por compromiso.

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
| Aviso push al celular cuando vence un plazo de pago | Must |
| Aviso push al celular el día en que una persona se comprometió a pagar | Must |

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
- `[RG-004]` Los avisos en iPhone dependen de reglas de Apple: exigen iOS 16.4 o superior y la app instalada en la pantalla de inicio, y Apple retira el permiso si un aviso no se muestra. Mitigación: la app siempre muestra cada aviso y `/avisos` permite enviar un aviso de prueba para confirmar que llega.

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

- `[CA-007]` **Dado** que el plazo de pago de Daniel venció hoy sin pago confirmado y el administrador tiene un dispositivo registrado, **Cuando** corre el cron diario de avisos, **Entonces** el dispositivo recibe una notificación «Venció el plazo de pago» con el nombre y la habitación de Daniel, y al día siguiente no recibe otra por el mismo plazo.
  - **Verificación:** tests en `lib/negocio/avisos.test.ts` (a quién y cuándo se avisa) y `lib/push/cron.test.ts` (una sola vez). En producción: `GET /api/push/cron` con `Authorization: Bearer <CRON_SECRET>` responde `{ data: { plazos, avisados, ... } }`, y el aviso de prueba de `/avisos` llega con la app cerrada.

- `[CA-008]` **Dado** que un arrendatario nuevo tiene arriendo de $150.000 y entrega $100.000 al entrar, **Cuando** el administrador lo registra con «Abono parcial recibido» y monto recibido $100.000, **Entonces** queda un abono de $100.000 y **ningún** pago mensual confirmado; la ficha muestra «$100.000 / $150.000» y el botón gris «Pagar con abono» (bloqueado hasta completar el arriendo); el semáforo sigue DA-010 (rojo si el día de pago ya llegó); con «+ Abono» de $50.000 el botón pasa a verde y, con «Pagar con abono», el mes se confirma por $150.000.
  - **Verificación:** `lib/negocio/alta.test.ts` (parcial ⇒ `confirmarMesEntrada === null` y el abono queda en el ciclo) y `lib/validaciones/alta.test.ts` (0 < recibido < monto; sin parcial en registro histórico). En producción, consulta de solo lectura: 1 `Abono` y 0 `PagoMensual` del mes de entrada.

- `[CA-009]` **Dado** que Daniel se comprometió a pagar el día 20 (el administrador registró una prórroga temporal con fecha 20), el mes sigue sin pago confirmado y el administrador tiene un dispositivo registrado, **Cuando** corre el cron diario de avisos el día 20, **Entonces** el dispositivo recibe una notificación «Compromiso de pago» con el nombre y la habitación de Daniel, y al día siguiente no recibe otra por la misma prórroga; si Daniel ya había pagado el mes, no recibe ninguna.
  - **Verificación:** tests en `lib/negocio/avisos.test.ts` (a quién y cuándo se avisa), `lib/push/cron.test.ts` (una sola vez) y `lib/push/cron-ruta.test.ts` (cableado del cron con la base simulada). En producción (solo lectura): consulta de `AvisoCompromiso` tras el día comprometido, con 1 fila por prórroga avisada. NO se verifica llamando a `GET /api/push/cron` a mano: ejecuta el cron real, manda las notificaciones y consume la reserva única; la forma de su respuesta (`compromisos: { detectados, avisados, ... }`) la fija `lib/push/cron-ruta.test.ts`. Que la notificación aparezca en el iPhone solo se comprueba en el teléfono.

- `[CA-010]` **Dado** que Benjamín tiene una prórroga temporal al día 15 y diciembre sin pago, **Cuando** el administrador abre `/prorrogas`, **Entonces** la ve en «Vigentes» con el botón «Anular», y la grilla muestra en su habitación un círculo violeta con el «15»; si se paga diciembre, o si llega el día 16 sin pago, la prórroga pasa al «Historial» («Mes pagado» o «No pagó en la fecha») y el círculo desaparece; si el administrador la anula, pasa al historial como «Anulada» y el día 15 no llega el aviso de compromiso.
  - **Verificación:** `lib/negocio/estado-prorroga.test.ts` (estados y círculo de la grilla), `lib/negocio/avisos.test.ts` (una anulada no avisa ni reemplaza a otra), `lib/prorrogas/anular-ruta.test.ts` (la ruta solo guarda `anuladaEn`). En producción (solo lectura): el estado de cada prórroga calculado con la función real. Que el círculo y la página se vean así solo se comprueba en el teléfono.

---

## §15. Trazabilidad

| Objetivo | Procesos | Reglas | Criterios de aceptación |
|----------|----------|--------|------------------------|
| OB-001 | PR-001 a PR-012, PR-ALT-001 a PR-ALT-004 | RN-001 a RN-023 | CA-001 a CA-010 |

# BUG-LEDGER — bugs y sus prevenciones (C-5)
> **Dueño:** Gerardo · **Actualizar cuando:** se cierre cualquier bug.
> Un bug NO está cerrado sin prevención: test en la capa más baja que lo reproduzca
> (preferido) o regla en CLAUDE.md. Lectura obligatoria en todo briefing de agente (A-1).

| ID | Detectado | Resuelto | Síntoma | Causa(s) raíz + factores contribuyentes | Arreglo (commit) | PREVENCIÓN (test en la capa más baja, o regla) | Barrido de clase | Recurrencia | Dueño |
|----|-----------|----------|---------|------------------------------------------|------------------|-----------------------------------------------|------------------|-------------|-------|
| B-001 | 2026-07-19 | 2026-07-19 | El día exacto en que se daba de baja a un arrendatario cambiaba la recaudación: irse el último día del mes dejaba la deuda de ese mes como esperada; cualquier otro día la borraba | Se comparaba el timestamp exacto de salida contra el fin de mes (`salida <= finMes`), con la fecha guardada a mediodía → el borde del último día se comportaba distinto | 27d3322 | test: `lib/negocio/recaudacion.test.ts` | Se revisó toda comparación de fecha en `recaudacion.ts`: se pasó a comparación por mes (no por instante) | no | Gerardo |
| B-002 | 2026-07-21 | 2026-07-21 | Un mes ya pagado mostraba deuda fantasma al subir el arriendo: pagó 100.000, se sube a 150.000 y aparecían 50.000 de deuda en un mes pagado | Lo esperado usaba el monto ACTUAL del arrendatario contra lo recaudado histórico, en vez de la foto del mes (viola RN-008) | 27d3322 | test: `lib/negocio/recaudacion.test.ts` | Se auditó todo uso de `arrendatario.monto` para cálculos por mes; la corrección de raíz (precio histórico) está planificada en TASK-1 | no | Gerardo |

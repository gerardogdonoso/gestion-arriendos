-- Limpiar abonos generados automáticamente por la migración de refactor.
-- Todos los registros actuales son artefactos de la copia Pago→Abono,
-- no representan abonos reales registrados por el admin.
DELETE FROM "Abono";

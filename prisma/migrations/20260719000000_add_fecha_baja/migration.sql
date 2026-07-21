-- AlterTable: fecha real de baja (no se mueve al editar otros campos, a diferencia de updatedAt)
ALTER TABLE "Arrendatario" ADD COLUMN     "fechaBaja" TIMESTAMP(3);

-- Backfill: para las bajas ya existentes, congelar el mejor dato disponible
-- (updatedAt, que es lo que el cálculo venía usando). Evita que sigan derivando.
UPDATE "Arrendatario" SET "fechaBaja" = "updatedAt" WHERE "estado" = 'baja';

-- Refactor: separar Pago (abono) en Abono + PagoMensual
-- Abono = plata recibida, solo fecha/monto, sin referencia a mes
-- PagoMensual = obligación mensual confirmada por admin

-- 1. Crear tabla Abono
CREATE TABLE "Abono" (
    "id" SERIAL NOT NULL,
    "arrendatarioId" INTEGER NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,
    "fechaAbono" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Abono_pkey" PRIMARY KEY ("id")
);

-- 2. Crear tabla PagoMensual
CREATE TABLE "PagoMensual" (
    "id" SERIAL NOT NULL,
    "arrendatarioId" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "anio" INTEGER NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,
    "confirmadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PagoMensual_pkey" PRIMARY KEY ("id")
);

-- 3. Migrar datos: copiar Pago → Abono (sin mes/anio)
INSERT INTO "Abono" ("id", "arrendatarioId", "monto", "fechaAbono", "createdAt", "updatedAt")
SELECT "id", "arrendatarioId", "monto", "fechaAbono", "createdAt", "updatedAt"
FROM "Pago";

-- Sincronizar secuencia de Abono con el max id copiado
SELECT setval('"Abono_id_seq"', COALESCE((SELECT MAX(id) FROM "Abono"), 1));

-- 4. Crear PagoMensual para meses donde la suma de abonos >= monto del arrendatario
--    (meses que históricamente estaban cubiertos)
INSERT INTO "PagoMensual" ("arrendatarioId", "mes", "anio", "monto", "confirmadoEn", "createdAt", "updatedAt")
SELECT
    p."arrendatarioId",
    p."mes",
    p."anio",
    a."monto",
    MAX(p."fechaAbono"),
    MIN(p."createdAt"),
    NOW()
FROM "Pago" p
JOIN "Arrendatario" a ON a."id" = p."arrendatarioId"
GROUP BY p."arrendatarioId", p."mes", p."anio", a."monto"
HAVING SUM(p."monto") >= a."monto";

-- 5. FK y restricciones en Abono
ALTER TABLE "Abono" ADD CONSTRAINT "Abono_arrendatarioId_fkey"
    FOREIGN KEY ("arrendatarioId") REFERENCES "Arrendatario"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- 6. FK y restricciones en PagoMensual
ALTER TABLE "PagoMensual" ADD CONSTRAINT "PagoMensual_arrendatarioId_fkey"
    FOREIGN KEY ("arrendatarioId") REFERENCES "Arrendatario"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PagoMensual" ADD CONSTRAINT "PagoMensual_arrendatarioId_mes_anio_key"
    UNIQUE ("arrendatarioId", "mes", "anio");

-- 7. Índices
CREATE INDEX "Abono_arrendatarioId_idx" ON "Abono"("arrendatarioId");
CREATE INDEX "PagoMensual_arrendatarioId_idx" ON "PagoMensual"("arrendatarioId");
CREATE INDEX "PagoMensual_mes_anio_idx" ON "PagoMensual"("mes", "anio");

-- 8. Eliminar tabla Pago antigua
DROP TABLE "Pago";

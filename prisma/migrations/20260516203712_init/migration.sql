-- CreateTable
CREATE TABLE "Arrendatario" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "habitacion" INTEGER NOT NULL,
    "fechaEntrada" TIMESTAMP(3) NOT NULL,
    "fechaPagoOrig" INTEGER NOT NULL,
    "fechaPagoVig" INTEGER NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'activo',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Arrendatario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pago" (
    "id" SERIAL NOT NULL,
    "arrendatarioId" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "anio" INTEGER NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,
    "fechaAbono" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pago_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Prorroga" (
    "id" SERIAL NOT NULL,
    "arrendatarioId" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "nuevaFechaPago" INTEGER NOT NULL,
    "mes" INTEGER,
    "anio" INTEGER,
    "deudaPenalizacion" DOUBLE PRECISION DEFAULT 0,
    "penalizacionPagada" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Prorroga_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Arrendatario_habitacion_idx" ON "Arrendatario"("habitacion");

-- CreateIndex
CREATE INDEX "Arrendatario_estado_idx" ON "Arrendatario"("estado");

-- CreateIndex
CREATE INDEX "Pago_arrendatarioId_idx" ON "Pago"("arrendatarioId");

-- CreateIndex
CREATE INDEX "Pago_mes_anio_idx" ON "Pago"("mes", "anio");

-- CreateIndex
CREATE INDEX "Prorroga_arrendatarioId_idx" ON "Prorroga"("arrendatarioId");

-- AddForeignKey
ALTER TABLE "Pago" ADD CONSTRAINT "Pago_arrendatarioId_fkey" FOREIGN KEY ("arrendatarioId") REFERENCES "Arrendatario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prorroga" ADD CONSTRAINT "Prorroga_arrendatarioId_fkey" FOREIGN KEY ("arrendatarioId") REFERENCES "Arrendatario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

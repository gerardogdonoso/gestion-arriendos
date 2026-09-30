-- CreateTable
CREATE TABLE "PushSuscripcion" (
    "id" SERIAL NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PushSuscripcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AvisoVencimiento" (
    "id" SERIAL NOT NULL,
    "arrendatarioId" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "anio" INTEGER NOT NULL,
    "enviadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AvisoVencimiento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PushSuscripcion_endpoint_key" ON "PushSuscripcion"("endpoint");

-- CreateIndex
CREATE INDEX "AvisoVencimiento_enviadoEn_idx" ON "AvisoVencimiento"("enviadoEn");

-- CreateIndex
CREATE UNIQUE INDEX "AvisoVencimiento_arrendatarioId_mes_anio_key" ON "AvisoVencimiento"("arrendatarioId", "mes", "anio");

-- AddForeignKey
ALTER TABLE "AvisoVencimiento" ADD CONSTRAINT "AvisoVencimiento_arrendatarioId_fkey" FOREIGN KEY ("arrendatarioId") REFERENCES "Arrendatario"("id") ON DELETE CASCADE ON UPDATE CASCADE;


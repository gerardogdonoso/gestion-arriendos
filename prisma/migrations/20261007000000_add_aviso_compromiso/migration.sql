-- CreateTable
CREATE TABLE "AvisoCompromiso" (
    "id" SERIAL NOT NULL,
    "prorrogaId" INTEGER NOT NULL,
    "enviadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AvisoCompromiso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AvisoCompromiso_prorrogaId_key" ON "AvisoCompromiso"("prorrogaId");

-- CreateIndex
CREATE INDEX "AvisoCompromiso_enviadoEn_idx" ON "AvisoCompromiso"("enviadoEn");

-- AddForeignKey
ALTER TABLE "AvisoCompromiso" ADD CONSTRAINT "AvisoCompromiso_prorrogaId_fkey" FOREIGN KEY ("prorrogaId") REFERENCES "Prorroga"("id") ON DELETE CASCADE ON UPDATE CASCADE;


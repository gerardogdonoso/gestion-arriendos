/*
  Warnings:

  - Changed the type of `nuevaFechaPago` on the `Prorroga` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "Prorroga" DROP COLUMN "nuevaFechaPago",
ADD COLUMN     "nuevaFechaPago" TIMESTAMP(3) NOT NULL;

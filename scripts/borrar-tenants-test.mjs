// scripts/borrar-tenants-test.mjs
// One-off: elimina permanentemente arrendatarios de prueba o duplicados
// junto con sus pagos y prórrogas asociadas, en una transacción atómica.
//
// IDs a borrar (revisar antes de correr):
//   1 → Pedro Soto Test (test data)
//   8 → Cristian nicolas vera valdebenito (duplicado, ya en baja)
//
// Uso:
//   node scripts/borrar-tenants-test.mjs       (BD definida en .env)
//
// Para correr contra producción, exportar DATABASE_URL antes:
//   PowerShell:
//     $env:DATABASE_URL = "<URL de producción>"
//     node scripts/borrar-tenants-test.mjs

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const IDS_A_BORRAR = [1, 8];

async function main() {
  const tenants = await prisma.arrendatario.findMany({
    where: { id: { in: IDS_A_BORRAR } },
    select: {
      id: true,
      nombre: true,
      piso: true,
      habitacion: true,
      estado: true,
      _count: { select: { pagos: true, prorrogas: true } },
    },
  });

  if (tenants.length === 0) {
    console.log("No se encontró ningún tenant con los IDs:", IDS_A_BORRAR);
    await prisma.$disconnect();
    return;
  }

  console.log("Se borrarán los siguientes tenants:");
  console.table(tenants);

  const resultado = await prisma.$transaction(async (tx) => {
    const pagos = await tx.pago.deleteMany({
      where: { arrendatarioId: { in: IDS_A_BORRAR } },
    });
    const prorrogas = await tx.prorroga.deleteMany({
      where: { arrendatarioId: { in: IDS_A_BORRAR } },
    });
    const arrendatarios = await tx.arrendatario.deleteMany({
      where: { id: { in: IDS_A_BORRAR } },
    });
    return {
      pagos: pagos.count,
      prorrogas: prorrogas.count,
      arrendatarios: arrendatarios.count,
    };
  });

  console.log("Eliminados:", resultado);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});

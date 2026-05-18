import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const marias = await prisma.arrendatario.findMany({
    where: { nombre: { contains: "Maria", mode: "insensitive" } },
    include: { prorrogas: true },
  });

  console.log("Encontrados:", marias.map((m) => ({
    id: m.id,
    nombre: m.nombre,
    fechaPagoOrig: m.fechaPagoOrig,
    fechaPagoVig: m.fechaPagoVig,
    prorrogas: m.prorrogas.length,
  })));

  for (const m of marias) {
    if (m.prorrogas.length === 0) continue;
    await prisma.prorroga.deleteMany({ where: { arrendatarioId: m.id } });
    await prisma.arrendatario.update({
      where: { id: m.id },
      data: { fechaPagoVig: m.fechaPagoOrig },
    });
    console.log(`Reset arrendatario ${m.id} (${m.nombre}): ${m.prorrogas.length} prórrogas eliminadas, fechaPagoVig=${m.fechaPagoOrig}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

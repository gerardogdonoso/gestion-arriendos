// Vista detalle del arrendatario
// PR-008: días restantes, abonos, deudas, monto, fechas
// CE-005: fecha de entrada original, fecha de pago vigente, historial de abonos

export default function ArrendatarioDetallePage({
  params,
}: {
  params: { id: string };
}) {
  return (
    <div>
      <h1>Detalle arrendatario #{params.id}</h1>
      {/* TODO: ArrendatarioDetalle component */}
    </div>
  );
}

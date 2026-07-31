// Estructura física del edificio: cuántas habitaciones tiene cada piso.
// FUENTE ÚNICA — la importan la grilla (HabitacionGrid), el alta de arrendatario
// (arrendatarios/nuevo) y el cambio de habitación (arrendatarios/[id]).
//
// Para agregar o quitar una habitación, cambiar SOLO el `total` del piso aquí.
// Las habitaciones de cada piso se numeran 1..total. No hay tabla de habitaciones:
// una habitación "existe" si su número cae dentro del `total` de su piso.
export const PISOS: ReadonlyArray<{ piso: number; total: number }> = [
  { piso: 1, total: 19 },
  { piso: 2, total: 5 },
];

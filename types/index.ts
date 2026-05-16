// Tipos globales — App de Gestión de Arriendos v1.0
// Fuente de verdad: docs/BRD.md §6 (Datos DA-001 a DA-016)

// DA-010: estado semáforo de pago
export type EstadoPago = "pagado" | "parcial" | "impago" | "vencido";

// DA-011: tipo de prórroga
export type TipoProrroga = "temporal" | "permanente";

// DA-007: estado del arrendatario
export type EstadoArrendatario = "activo" | "baja";

// DA-001 a DA-007
export interface Arrendatario {
  id: number;
  nombre: string;           // DA-001
  telefono: string;         // DA-002
  habitacion: number;       // DA-003
  fechaEntrada: Date;       // DA-004 — INMUTABLE (RN-002)
  fechaPagoOrig: number;    // día del mes original
  fechaPagoVig: number;     // día del mes vigente (puede cambiar por prórroga permanente)
  monto: number;            // DA-006
  estado: EstadoArrendatario; // DA-007
}

// DA-008 a DA-009
export interface Pago {
  id: number;
  arrendatarioId: number;
  mes: number;
  anio: number;
  monto: number;            // DA-009
  fechaAbono: Date;         // DA-008
}

// DA-011 a DA-013
export interface Prorroga {
  id: number;
  arrendatarioId: number;
  tipo: TipoProrroga;       // DA-011
  nuevaFechaPago: number;   // DA-012
  mes?: number;             // solo para temporales
  anio?: number;            // solo para temporales
  deudaPenalizacion?: number; // DA-013
  penalizacionPagada: boolean;
}

// Vista enriquecida de habitación para la grilla principal (CE-001)
export interface HabitacionVista {
  numero: number;           // 1 a 20
  ocupada: boolean;
  arrendatario?: Arrendatario;
  estadoPago?: EstadoPago;  // DA-010
  diasRestantes?: number;   // días hasta la próxima fecha de pago
  diasAtraso?: number;      // días de atraso si corresponde
  montoAbonado?: number;    // suma de abonos del mes actual
  montoPendiente?: number;  // monto - montoAbonado
  prorrogaActiva?: Prorroga;
}

// DA-014 a DA-016: recaudación
export interface ResumenRecaudacion {
  totalAnio: number;        // DA-014
  totalMesActual: number;   // DA-015
  pendienteMesActual: number; // DA-016
  mes: number;
  anio: number;
}

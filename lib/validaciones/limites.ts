// Límites centralizados de validación de inputs.
// Se aplican tanto en frontend (maxLength + client guards) como en
// backend (bounds check en cada POST/PUT) para defensa en profundidad.

export const LIMITES = {
  MONTO_MAX: 100_000_000,        // $100M CLP por arrendatario o pago
  MONTO_MIN: 1,
  NOMBRE_MAX: 100,               // nombre completo
  NOMBRE_MIN: 2,
  TELEFONO_MIN: 8,               // sin código país, chileno básico
  TELEFONO_MAX: 15,              // E.164 estándar
  IDENTIFICACION_MAX: 20,        // RUT formateado ~12, DNI/pasaporte variable
  DIRECCION_MAX: 200,
  NOTAS_MAX: 500,
  ANIO_MIN: 2020,
  DIA_PAGO_MIN: 1,
  DIA_PAGO_MAX: 31,
  MES_MIN: 1,
  MES_MAX: 12,
} as const;

export function anioMax(): number {
  return new Date().getFullYear();
}

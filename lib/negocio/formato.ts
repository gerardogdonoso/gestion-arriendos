// Utilidades de formato para inputs del usuario.
// Aplicadas a forms para guiar al usuario y evitar errores de captura.

/**
 * Retorna solo los dígitos del string (descarta letras, espacios, símbolos).
 * Uso típico: teléfonos, año, día de pago.
 */
export function soloDigitos(input: string): string {
  return input.replace(/\D/g, "");
}

/**
 * Formatea un monto con separador de miles "es-CL" (punto).
 * "150000" → "150.000"
 * "1000000" → "1.000.000"
 * "" → ""
 */
export function formatearMonto(input: string | number): string {
  const digitos = String(input).replace(/\D/g, "");
  if (!digitos) return "";
  return Number(digitos).toLocaleString("es-CL");
}

/**
 * Parsea un monto formateado a número.
 * "150.000" → 150000
 * "" → 0
 */
export function parseMonto(formatted: string): number {
  const digitos = formatted.replace(/\D/g, "");
  return digitos ? Number(digitos) : 0;
}

/**
 * Formatea un RUT chileno con puntos y guion antes del dígito verificador.
 * "123456789"   → "12.345.678-9"
 * "12345678k"   → "1.234.567-8K"... wait
 *
 * El RUT tiene un cuerpo numérico + 1 dígito verificador (0-9 o K).
 * Filtra a [0-9K], pone guion antes del último carácter, puntos cada 3 dígitos.
 */
export function formatearRut(input: string): string {
  const limpio = input.replace(/[^0-9kK]/g, "").toUpperCase();
  if (!limpio) return "";
  if (limpio.length === 1) return limpio;

  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);

  // Solo números en el cuerpo (la K solo puede ir al final como dv)
  const cuerpoSoloNumeros = cuerpo.replace(/[^0-9]/g, "");
  const cuerpoFormat = cuerpoSoloNumeros.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  return cuerpoFormat ? `${cuerpoFormat}-${dv}` : dv;
}

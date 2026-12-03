// Fórmulas de la metodología (spec §8). Todas las tasas como decimales: 0.24 = 24%.

/** TEM a partir de una TNA con capitalización cada `d` días. */
export function temDesdeTna(tna: number, d: number): number {
  return Math.pow(1 + (tna * d) / 365, 30 / d) - 1;
}

/** TEA a partir de una TNA con capitalización cada `d` días. */
export function teaDesdeTna(tna: number, d: number): number {
  return Math.pow(1 + (tna * d) / 365, 365 / d) - 1;
}

/** TEM equivalente de un rendimiento `r` obtenido en `dias` (por ejemplo, la variación de cuotaparte de un fondo). */
export function temDesdeRendimiento(r: number, dias: number): number {
  return Math.pow(1 + r, 30 / dias) - 1;
}

/** TEA equivalente de un rendimiento `r` obtenido en `dias`. */
export function teaDesdeRendimiento(r: number, dias: number): number {
  return Math.pow(1 + r, 365 / dias) - 1;
}

/** TNA equivalente de un rendimiento `r` obtenido en `dias`. */
export function tnaDesdeRendimiento(r: number, dias: number): number {
  return (r * 365) / dias;
}

/** TEM de una LECAP/BONCAP a partir del valor final y el precio. */
export function temLetra(valorFinal: number, precio: number, diasAlVencimiento: number): number {
  return Math.pow(valorFinal / precio, 30 / diasAlVencimiento) - 1;
}

/** Tasa real mensual. */
export function tasaReal(tem: number, inflacionMensual: number): number {
  return (1 + tem) / (1 + inflacionMensual) - 1;
}

export type Referencia = 'gana' | 'empata' | 'debajo';

/** Le gana / empata / por debajo contra una referencia mensual, con tolerancia de 0,1 p.p. (guía de estilo: nunca "Pierde") */
export function compararConReferencia(tem: number, referencia: number, tolerancia = 0.001): Referencia {
  if (tem > referencia + tolerancia) return 'gana';
  if (tem < referencia - tolerancia) return 'debajo';
  return 'empata';
}

export const TEXTO_REFERENCIA: Record<Referencia, string> = {
  gana: 'Le gana',
  empata: 'Empata',
  debajo: 'Por debajo',
};

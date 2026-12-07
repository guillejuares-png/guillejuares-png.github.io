// Base de comparación de cada fondo: contra qué referencia tiene sentido mirarlo.
// Un fondo dólar linked no se compara con la inflación sino con la suba del dólar oficial; uno TAMAR, con la TAMAR.
// Fuente: datos/bases-fondos.json (composición semanal de cartera de la CNV; ficha de la gestora cuando hace falta) + reglas por categoría.
// Lo que no se puede saber con certeza queda "Sin clasificar": no se adivina.
import basesJson from '../../datos/bases-fondos.json';

export type BaseId = 'money_market' | 'tasa_fija' | 'cer' | 'dolar_linked' | 'tamar' | 'privada' | 'bonos_usd' | 'mixta' | 'dolares' | 'sin_clasificar';

export const BASES: Record<BaseId, { nombre: string; def: string }> = {
  money_market: { nombre: 'Money market', def: 'Cuentas remuneradas, plazos fijos y cauciones a muy corto plazo.' },
  tasa_fija: { nombre: 'Tasa fija', def: 'Mayormente letras y bonos a tasa fija en pesos (LECAP, BONCAP).' },
  cer: { nombre: 'CER', def: 'Mayormente bonos que ajustan por inflación (CER).' },
  dolar_linked: { nombre: 'Dólar linked', def: 'Busca seguir al dólar oficial: bonos dólar linked o futuros de dólar.' },
  tamar: { nombre: 'TAMAR', def: 'Mayormente bonos a tasa variable TAMAR.' },
  privada: { nombre: 'Deuda de empresas', def: 'Mayormente deuda privada: obligaciones negociables, fideicomisos financieros, cheques y pagarés.' },
  bonos_usd: { nombre: 'Bonos en dólares', def: 'Fondo en pesos con la cartera mayormente en bonos en dólares (del Tesoro, provincias o empresas): su valor sigue sobre todo al dólar financiero.' },
  mixta: { nombre: 'Varias bases', def: 'Combina tasa fija, CER, TAMAR y otros activos sin uno que predomine.' },
  dolares: { nombre: 'En dólares', def: 'Fondo en dólares.' },
  sin_clasificar: { nombre: 'Sin clasificar', def: 'Todavía no hay una composición de cartera que permita definir su base.' },
};

type Carga = { base: BaseId; fuente: string; url?: string };
const MANUAL = (basesJson as unknown as { fondos: Record<string, Carga> }).fondos;

export function baseDeFondo(fondo: string, categoria: string): { base: BaseId; fuente: string | null; url: string | null } {
  const m = MANUAL[fondo];
  if (m) return { base: m.base, fuente: m.fuente, url: m.url ?? null };
  if (categoria.startsWith('money_market_') && categoria !== 'money_market_usd') return { base: 'money_market', fuente: null, url: null };
  if (categoria.endsWith('_usd') || categoria.includes('_usd_')) return { base: 'dolares', fuente: null, url: null };
  // Por el nombre, solo cuando lo dice explícitamente ("cobertura" no alcanza: Adcap Cobertura es CER)
  if (/\bd[oó]lar linked\b/i.test(fondo)) return { base: 'dolar_linked', fuente: 'Por el nombre del fondo', url: null };
  if (/\bCER\b/.test(fondo)) return { base: 'cer', fuente: 'Por el nombre del fondo', url: null };
  if (/\bTAMAR\b/i.test(fondo)) return { base: 'tamar', fuente: 'Por el nombre del fondo', url: null };
  return { base: 'sin_clasificar', fuente: null, url: null };
}

// ---------- Referencias según la base ----------
import historiaJson from '../data/bcra-historia.json';
import bcraJson from '../data/bcra.json';
import { temDesdeTna } from './tasas';

const dolarDiario = (historiaJson as unknown as { series: { dolar_a3500: { diario: [string, number][] } } }).series.dolar_a3500.diario;
const dolarEn = (f: string) => { let v: number | null = null; for (const [d, x] of dolarDiario) { if (d <= f) v = x; else break; } return v; };

/** Suba del dólar oficial (A 3500) entre dos fechas, llevada a 30 días (null si no hay dato) */
export function temDolar(desde: string, hasta: string, dias: number): number | null {
  const d0 = dolarEn(desde);
  const d1 = dolarEn(hasta);
  return d0 && d1 ? Math.pow(d1 / d0, 30 / dias) - 1 : null;
}
/** TAMAR de bancos privados (último dato), como tasa efectiva mensual */
export const tamarTem = temDesdeTna((bcraJson as unknown as { series: { tamar: { valor: number } } }).series.tamar.valor, 30);

/** Referencia de un fondo para un período: dólar linked → dólar oficial; TAMAR → TAMAR; si no, `porDefecto`. */
export function referenciaDe(
  base: BaseId, periodo: { desde: string; dias: number }, hasta: string,
  porDefecto: { tem: number; nombre: string; texto: string },
): { tem: number; nombre: string; texto: string } | null {
  if (base === 'dolar_linked') {
    const t = temDolar(periodo.desde, hasta, periodo.dias);
    return t === null ? null : { tem: t, nombre: 'el dólar oficial', texto: 'suba del dólar oficial en el período' };
  }
  if (base === 'tamar') return { tem: tamarTem, nombre: 'la TAMAR', texto: 'TAMAR de bancos privados' };
  return porDefecto;
}

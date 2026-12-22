// Junta las fuentes de datos de la web en un solo lugar:
//  - src/data/bcra.json    → BCRA e INDEC (scripts/bcra/actualizar.mjs)       · real
//  - src/data/fondos.json  → CAFCI (scripts/cafci/procesar.mjs)               · real
//  - src/data/hoy.json     → lo que todavía no tiene fuente automática        · EJEMPLO
import bcraJson from '../data/bcra.json';
import fondosJson from '../data/fondos.json';
import hoy from '../data/hoy.json';
import billeterasJson from '../data/billeteras.json';
import clasesJson from '../data/fondos-clases.json';
import licitacionesJson from '../data/licitaciones.json';
import {
  temDesdeTna, teaDesdeTna, temDesdeRendimiento, teaDesdeRendimiento, tnaDesdeRendimiento,
} from './tasas';
import { numero, pct, fecha } from './formato';
import { logoBanco, logoGestora, logoBilletera } from '../data/logos';

const gestoraCorta = (s: string) => s.replace(/\s+(S\.\s?A\.|S\.\s?G\.|G\.\s?F\.|S\.A\.U\.).*$/, '');

// ---------- Tipos ----------
export type Moneda = 'ARS' | 'USD';
export type Opcion = {
  id: string; moneda: Moneda; nombre: string; tipo: string; seccion: string;
  tna: number; tem: number; tea: number; varSemana: number | null;
  plazo_dias: number; disponibilidad: string; riesgo: string; tope?: string;
  fuente: string; fecha: string; muestra: boolean;
  logo?: string | null; // logo oficial de la entidad, si lo hay
  entidad?: string; // para las iniciales cuando no hay logo
  icono?: string; // filas genéricas sin una entidad (ej. caución): ícono de la sección
};
export type Indicador = {
  id: string; nombre: string; valor: number; formato: 'pct1' | 'pct2' | 'pesos' | 'puntos';
  detalle: string; fuente: string; fecha: string; destacado?: boolean; muestra: boolean;
};
export type Cambio = { texto: string; tipo: string; fuente: string; fecha: string; muestra: boolean };

type Serie = { id: number; nombre: string; fuente: string; valor: number; fecha: string; anterior: { valor: number; fecha: string } | null };
type Banco = {
  codigo: number; entidad: string; grupo: string; tna_clientes: number | null; tna_no_clientes: number | null; web: string | null;
  semana_anterior: { tna_clientes: number | null; tna_no_clientes: number | null } | null;
};
type Categoria = {
  nombre: string; moneda: string; flujo_dia: number; patrimonio: number;
  mejores: { nombre: string; codigo_cafci: number; sociedad_gerente: string; rend_mes: number; plazo_rescate_dias: number }[];
};

export const bcra = bcraJson as unknown as {
  actualizado: string; series: Record<string, Serie>;
  plazo_fijo: { consultado: string; base_semana_anterior: string | null; fuente: string; url_fuente: string; condiciones: string; bancos: Banco[] };
};
export const fondos = fondosJson as unknown as typeof fondosJson & { categorias: Record<string, Categoria> };

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** "2026-10-31" → "octubre" */
export const mes = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1];
/** "Banco de Galicia y Buenos Aires S.A." → "Banco de Galicia y Buenos Aires" */
export const nombreEntidad = (s: string) =>
  s.replace(/\s+(S\.\s?A\.?\s?U?\.?|SOCIEDAD ANONIMA|COOPERATIVO LIMITADO|COMPAÑ[IÍ]A FINANCIERA).*$/i, '')
    .toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
    .replace(/\b(De|Del|La|Las|Los|Y)\b/g, (w) => w.toLowerCase()).replace(/\bBbva\b/, 'BBVA').replace(/\bCmf\b/, 'CMF').replace(/\bVoii\b/, 'VOII').replace(/\bReba\b/, 'Reba')
    // El BCRA escribe los nombres sin tildes y en mayúsculas
    .replace(/\bNacion\b/, 'Nación').replace(/\bCordoba\b/, 'Córdoba')
    .replace(/\b(And|Of)\b/g, (w) => w.toLowerCase()).replace(/\(argentina\)/, '(Argentina)');

// ---------- Fecha de actualización (la más reciente de las fuentes reales) ----------
export const actualizado = bcra.actualizado;

// ---------- Referencias del ranking ----------
const infl = bcra.series.inflacion_mensual;
const pfUsd = bcra.series.plazo_fijo_usd_promedio;
export const referencias = {
  ARS: { tem: infl.valor, texto: `Inflación de ${mes(infl.fecha)}`, fuente: 'INDEC', fecha: infl.fecha, periodo: true },
  USD: { tem: temDesdeTna(pfUsd.valor, 30), texto: 'Plazo fijo en dólares, promedio', fuente: 'BCRA', fecha: pfUsd.fecha, periodo: false },
} as const;

// ---------- Indicadores del día ----------
const s = bcra.series;
export const indicadores: Indicador[] = [
  { id: 'inflacion', nombre: `Inflación de ${mes(infl.fecha)}`, valor: infl.valor, formato: 'pct1', detalle: `mensual · ${pct(s.inflacion_interanual.valor, 1)} interanual`, fuente: 'INDEC', fecha: infl.fecha, destacado: true, muestra: false },
  { id: 'oficial', nombre: 'Dólar oficial mayorista', valor: s.dolar_a3500.valor, formato: 'pesos', detalle: 'Com. A 3500', fuente: 'BCRA', fecha: s.dolar_a3500.fecha, muestra: false },
  // Reemplaza al dólar MEP: el MEP se calcula con precios de BYMA, que no se pueden publicar sin licencia
  { id: 'minorista', nombre: 'Dólar minorista', valor: s.dolar_minorista.valor, formato: 'pesos', detalle: 'promedio vendedor', fuente: 'BCRA', fecha: s.dolar_minorista.fecha, muestra: false },
  ...(hoy.indicadores as Omit<Indicador, 'muestra'>[]).map((i) => ({ ...i, muestra: true })),
  { id: 'pf', nombre: 'Plazo fijo promedio', valor: s.plazo_fijo_promedio.valor, formato: 'pct2', detalle: 'TNA a 30 días', fuente: 'BCRA', fecha: s.plazo_fijo_promedio.fecha, muestra: false },
  { id: 'tamar', nombre: 'TAMAR', valor: s.tamar.valor, formato: 'pct2', detalle: 'TNA, bancos privados', fuente: 'BCRA', fecha: s.tamar.fecha, muestra: false },
];
/** Los datos mensuales se muestran por período ("octubre 2026"), no por día. */
export const fechaIndicador = (i: Indicador) => (i.id === 'inflacion' ? `${mes(i.fecha)} ${i.fecha.slice(0, 4)}` : fecha(i.fecha));

// ---------- Opciones del ranking ----------
const disponibilidad = (d: number) => (d === 0 ? 'En el día' : `T+${d}`);

// Fondos (CAFCI): mejor clase de cada categoría, rendimiento de los últimos `dias_mes` días
const FONDOS_EN_HOY = [
  { cat: 'money_market_clasico', riesgo: 'Bajo' },
  { cat: 'renta_fija_t1', riesgo: 'Medio' },
  { cat: 'money_market_usd', riesgo: 'Bajo' },
  { cat: 'renta_fija_usd_corto', riesgo: 'Medio' },
];
const opcionesFondos: Opcion[] = FONDOS_EN_HOY.flatMap(({ cat, riesgo }) => {
  const c = fondos.categorias[cat];
  const m = c?.mejores[0];
  if (!m) return [];
  return [{
    id: `fci-${cat}`, moneda: c.moneda as Moneda, nombre: m.nombre,
    tipo: `${c.nombre} · ${gestoraCorta(m.sociedad_gerente)}`,
    logo: logoGestora(gestoraCorta(m.sociedad_gerente)), entidad: gestoraCorta(m.sociedad_gerente),
    seccion: `fondos/${m.codigo_cafci}`, // enlace a la ficha del fondo
    tem: temDesdeRendimiento(m.rend_mes, fondos.dias_mes),
    tea: teaDesdeRendimiento(m.rend_mes, fondos.dias_mes),
    tna: tnaDesdeRendimiento(m.rend_mes, fondos.dias_mes),
    varSemana: null, // hace falta una semana de historial propio
    plazo_dias: m.plazo_rescate_dias, disponibilidad: disponibilidad(m.plazo_rescate_dias), riesgo,
    fuente: 'CAFCI', fecha: fondos.fecha, muestra: false,
  }];
});

// Plazo fijo (BCRA): la mejor tasa a la que puede acceder cualquiera (no clientes)
const bancos = bcra.plazo_fijo.bancos;
const mejorPf = Math.max(...bancos.map((b) => b.tna_no_clientes ?? 0));
const conMejor = bancos.filter((b) => b.tna_no_clientes === mejorPf);
const mejorPfAntes = bancos.some((b) => b.semana_anterior)
  ? Math.max(...bancos.map((b) => b.semana_anterior?.tna_no_clientes ?? 0))
  : null;
const pfDias = 30;
const opcionesPf: Opcion[] = mejorPf > 0 ? [{
  id: 'pf-mejor', moneda: 'ARS', nombre: 'Plazo fijo, mejor tasa para no clientes',
  tipo: conMejor.length === 1 ? nombreEntidad(conMejor[0].entidad) : `${conMejor.length} bancos: ${conMejor.slice(0, 3).map((b) => nombreEntidad(b.entidad)).join(', ')}${conMejor.length > 3 ? '…' : ''}`,
  seccion: 'plazo-fijo',
  // Con un solo banco, su logo; con varios empatados, el ícono de la sección
  logo: conMejor.length === 1 ? logoBanco(conMejor[0].codigo) : null,
  entidad: conMejor.length === 1 ? nombreEntidad(conMejor[0].entidad) : 'Plazo fijo',
  icono: conMejor.length === 1 ? undefined : 'banco',
  tna: mejorPf, tem: temDesdeTna(mejorPf, pfDias), tea: teaDesdeTna(mejorPf, pfDias),
  varSemana: mejorPfAntes ? temDesdeTna(mejorPf, pfDias) - temDesdeTna(mejorPfAntes, pfDias) : null,
  plazo_dias: pfDias, disponibilidad: 'Al vencimiento (30 días)', riesgo: 'Bajo',
  fuente: 'BCRA', fecha: bcra.plazo_fijo.consultado, muestra: false,
}] : [];

// Billeteras (spec §5.3): carga manual semanal (datos/billeteras.json) + rendimiento real de CAFCI si invierten en un fondo
type BilleteraCarga = {
  id: string; nombre: string; moneda: string; tipo: 'fondo' | 'cuenta_remunerada'; codigo_cafci: number | null;
  tna_publicada: number | null; tope: number | null; condiciones: string; fuente_url: string; verificado: string | null;
  tna_hasta?: number | null; // tasa máxima con condiciones, cuando la billetera no publica la base
  nota?: string; // por qué queda fuera del ranking
  sin_tope?: boolean; // la billetera dice explícitamente que no hay tope
};
type ClaseFondo = (typeof clasesJson.clases)[number];
const clasesPorCodigo = new Map<number, ClaseFondo>(clasesJson.clases.map((c) => [c.codigo, c]));
const DIAS_DATO_VIEJO = 7;
const hoyIso = bcra.plazo_fijo.consultado;

export type Billetera = BilleteraCarga & {
  fondo: ClaseFondo | null;
  tem: number | null; // la que usamos para comparar
  temFondo: number | null; tnaFondo: number | null; // lo que efectivamente rindió el fondo (CAFCI)
  temPublicada: number | null; // lo que dice la billetera
  origen: 'cafci' | 'publicada' | null;
  diasDesdeVerificado: number | null; viejo: boolean;
};
export const billeteras: Billetera[] = (billeterasJson.billeteras as BilleteraCarga[]).map((b) => {
  const fondo = b.codigo_cafci ? clasesPorCodigo.get(b.codigo_cafci) ?? null : null;
  const conRend = fondo && fondo.fecha === fondos.fecha && fondo.rmes !== null;
  const temFondo = conRend ? temDesdeRendimiento(fondo!.rmes!, fondos.dias_mes) : null;
  const tnaFondo = conRend ? tnaDesdeRendimiento(fondo!.rmes!, fondos.dias_mes) : null;
  const temPublicada = b.tna_publicada !== null ? temDesdeTna(b.tna_publicada, 1) : null;
  const diasDesdeVerificado = b.verificado ? Math.round((Date.parse(hoyIso) - Date.parse(b.verificado)) / 86_400_000) : null;
  // Si es un fondo, manda lo que efectivamente rindió (CAFCI); si es una cuenta, la tasa publicada verificada
  const origen = temFondo !== null ? 'cafci' : temPublicada !== null && b.verificado ? 'publicada' : null;
  return {
    ...b, fondo, temFondo, tnaFondo, temPublicada, origen,
    tem: origen === 'cafci' ? temFondo : origen === 'publicada' ? temPublicada : null,
    diasDesdeVerificado, viejo: diasDesdeVerificado !== null && diasDesdeVerificado > DIAS_DATO_VIEJO,
  };
});

const opcionesBilleteras: Opcion[] = billeteras
  .filter((b) => b.tem !== null)
  .map((b) => ({
    id: `bill-${b.id}`, moneda: b.moneda as Moneda, nombre: b.nombre,
    tipo: b.tipo !== 'fondo' ? 'Billetera · cuenta remunerada'
      : b.fondo?.nombre ? `Billetera · invierte en ${b.fondo.nombre}` : 'Billetera · invierte en un fondo que no informa',
    tope: b.tope ? `Hasta $${numero(b.tope)}` : undefined,
    seccion: 'billeteras',
    logo: logoBilletera(b.id), entidad: b.nombre,
    tem: b.tem!, tea: Math.pow(1 + b.tem!, 365 / 30) - 1,
    tna: b.origen === 'cafci' ? b.tnaFondo! : b.tna_publicada!,
    varSemana: null,
    plazo_dias: 0, disponibilidad: 'En el día', riesgo: 'Bajo',
    fuente: b.origen === 'cafci' ? 'CAFCI' : 'Sitio de la billetera',
    fecha: b.origen === 'cafci' ? fondos.fecha : b.verificado!,
    muestra: false,
  }));

// Letras del Tesoro a tasa fija (Secretaría de Finanzas): la más corta y la más larga de las últimas licitaciones.
// Es la tasa de corte del día de la licitación, no un precio de mercado: se aclara en el tipo y en la fuente.
type Licitado = { ticker: string; tipo: string; vencimiento: string | null; tem: number | null; fecha_licitacion: string };
const vigentesFija = (licitacionesJson.instrumentos as Licitado[])
  .filter((i) => (i.tipo === 'lecap' || i.tipo === 'boncap') && i.tem !== null && i.vencimiento && i.vencimiento > hoyIso)
  .sort((a, b) => a.vencimiento!.localeCompare(b.vencimiento!));
// Preferir títulos licitados en los últimos 31 días: su tasa de corte está más cerca de la actual
const hace31 = new Date(Date.parse(hoyIso) - 31 * 86_400_000).toISOString().slice(0, 10);
const recientesFija = vigentesFija.filter((i) => i.fecha_licitacion >= hace31);
const tasaFija = recientesFija.length >= 2 ? recientesFija : vigentesFija;
const letrasHoy = tasaFija.length > 1 ? [tasaFija[0], tasaFija.at(-1)!] : tasaFija;
const opcionesLetras: Opcion[] = letrasHoy.map((i) => {
  const dias = Math.round((Date.parse(i.vencimiento!) - Date.parse(hoyIso)) / 86_400_000);
  const tna = (Math.pow(1 + i.tem!, 365 / 30) - 1); // solo para la columna TNA: equivalente anual efectiva
  return {
    id: `letra-${i.ticker}`, moneda: 'ARS', nombre: `${i.tipo === 'boncap' ? 'BONCAP' : 'LECAP'} ${i.ticker}`,
    tipo: `${i.tipo === 'boncap' ? 'Bono' : 'Letra'} del Tesoro a tasa fija · tasa de corte en la licitación del ${fecha(i.fecha_licitacion)}`,
    seccion: 'letras', logo: null, entidad: 'Tesoro', icono: 'curva',
    tem: i.tem!, tea: tna, tna: (i.tem! * 365) / 30, varSemana: null,
    plazo_dias: dias, disponibilidad: `Al vencimiento (${dias} días)`, riesgo: 'Medio',
    fuente: 'Sec. de Finanzas', fecha: i.fecha_licitacion, muestra: false,
  };
});

// Ejemplos (todavía sin fuente automática)
const opcionesEjemplo: Opcion[] = hoy.opciones.map((o) => {
  const tem = temDesdeTna(o.tna, o.cap_dias);
  return {
    ...o, moneda: o.moneda as Moneda, tem, tea: teaDesdeTna(o.tna, o.cap_dias),
    logo: null, entidad: o.nombre, icono: ({ cauciones: 'caucion', letras: 'curva', billeteras: 'billetera', 'plazo-fijo': 'banco' } as Record<string, string>)[o.seccion] ?? 'hoy',
    varSemana: tem - temDesdeTna(o.tna_semana_anterior, o.cap_dias), muestra: true,
  };
});

export const opciones: Opcion[] = [...opcionesFondos, ...opcionesPf, ...opcionesBilleteras, ...opcionesLetras, ...opcionesEjemplo];

// ---------- Qué cambió ----------
const mm = fondos.categorias.money_market_clasico;
const flujoMillones = Math.round(mm.flujo_dia / 1e6);
const cambiosPf: Cambio[] = bancos
  .filter((b) => b.semana_anterior?.tna_no_clientes && b.tna_no_clientes && b.tna_no_clientes !== b.semana_anterior.tna_no_clientes)
  .map((b) => ({
    texto: `${nombreEntidad(b.entidad)} ${b.tna_no_clientes! > b.semana_anterior!.tna_no_clientes! ? 'subió' : 'bajó'} la tasa de plazo fijo para no clientes de ${pct(b.semana_anterior!.tna_no_clientes!, 2)} a ${pct(b.tna_no_clientes!, 2)} en la última semana.`,
    tipo: 'tasa', fuente: 'BCRA', fecha: bcra.plazo_fijo.consultado, muestra: false,
  }));
export const cambios: Cambio[] = [
  {
    texto: `${flujoMillones >= 0 ? 'Entraron' : 'Salieron'} $${numero(Math.abs(flujoMillones))} millones netos de los fondos money market en pesos el último día hábil (del ${fecha(fondos.fecha_anterior)} al ${fecha(fondos.fecha)}): ${pct(Math.abs(mm.flujo_dia) / mm.patrimonio, 1)} de lo que administran.`,
    tipo: 'flujo', fuente: 'CAFCI', fecha: fondos.fecha, muestra: false,
  },
  ...cambiosPf.slice(0, 3),
  ...(() => {
    // Última licitación del Tesoro (Secretaría de Finanzas)
    const u = licitacionesJson.ultima as { fecha: string; adjudicado_billones: number | null; instrumentos: { ticker: string; tipo: string; tem: number | null }[] };
    if (!u) return [];
    const fija = u.instrumentos.filter((i) => i.tem !== null).map((i) => `${i.ticker} a ${pct(i.tem!)} por mes`);
    return [{
      texto: `El Tesoro adjudicó ${u.adjudicado_billones !== null ? `$${numero(u.adjudicado_billones, 2)} billones` : 'deuda'} en ${u.instrumentos.length} títulos${fija.length ? `; a tasa fija colocó ${fija.join(' y ')}` : ''}.`,
      tipo: 'licitacion', fuente: 'Sec. de Finanzas', fecha: u.fecha, muestra: false,
    }];
  })(),
  ...hoy.cambios.map((c) => ({ ...c, muestra: true })),
];

export const notaMuestra = hoy.nota_muestra;

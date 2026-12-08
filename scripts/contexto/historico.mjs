// Contexto histórico para la sección Mercado:
//  - Externo: cambios de la tasa de la Reserva Federal (página oficial de la Fed) y la BADLAR local en el mismo período.
//  - Local: dólar oficial, dólar MEP y BADLAR alrededor de cada elección nacional desde 2011.
// Fuentes: Reserva Federal (openmarket.htm), BCRA (API de Estadísticas Monetarias v4.0, series 5 y 7),
// ArgentinaDatos (dólar MEP / bolsa: fuente NO oficial, recopila cotizaciones de mercado; disponible desde oct-2018).
// Genera src/data/contexto.json. Uso: node scripts/contexto/historico.mjs

import { writeFile, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SALIDA = join(RAIZ, 'src', 'data', 'contexto.json');
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; web-corto-plazo)' };
const hoyIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());

// ---------- Elecciones nacionales (Dirección Nacional Electoral) ----------
const DINE = (a) => `https://www.argentina.gob.ar/dine/resultados-electorales/elecciones-${a}`;
const ELECCIONES = [
  { fecha: '2011-08-14', tipo: 'paso', nombre: 'PASO 2011', cargo: 'Presidente', url: DINE(2011) },
  { fecha: '2011-10-23', tipo: 'generales', nombre: 'Generales 2011', cargo: 'Presidente', url: DINE(2011) },
  { fecha: '2013-08-11', tipo: 'paso', nombre: 'PASO 2013', cargo: 'Legislativas', url: DINE(2013) },
  { fecha: '2013-10-27', tipo: 'generales', nombre: 'Generales 2013', cargo: 'Legislativas', url: DINE(2013) },
  { fecha: '2015-08-09', tipo: 'paso', nombre: 'PASO 2015', cargo: 'Presidente', url: DINE(2015) },
  { fecha: '2015-10-25', tipo: 'generales', nombre: 'Generales 2015', cargo: 'Presidente', url: DINE(2015) },
  { fecha: '2015-11-22', tipo: 'balotaje', nombre: 'Balotaje 2015', cargo: 'Presidente', url: DINE(2015) },
  { fecha: '2017-08-13', tipo: 'paso', nombre: 'PASO 2017', cargo: 'Legislativas', url: DINE(2017) },
  { fecha: '2017-10-22', tipo: 'generales', nombre: 'Generales 2017', cargo: 'Legislativas', url: DINE(2017) },
  { fecha: '2019-08-11', tipo: 'paso', nombre: 'PASO 2019', cargo: 'Presidente', url: DINE(2019) },
  { fecha: '2019-10-27', tipo: 'generales', nombre: 'Generales 2019', cargo: 'Presidente', url: DINE(2019) },
  { fecha: '2021-09-12', tipo: 'paso', nombre: 'PASO 2021', cargo: 'Legislativas', url: DINE(2021) },
  { fecha: '2021-11-14', tipo: 'generales', nombre: 'Generales 2021', cargo: 'Legislativas', url: DINE(2021) },
  { fecha: '2023-08-13', tipo: 'paso', nombre: 'PASO 2023', cargo: 'Presidente', url: DINE(2023) },
  { fecha: '2023-10-22', tipo: 'generales', nombre: 'Generales 2023', cargo: 'Presidente', url: DINE(2023) },
  { fecha: '2023-11-19', tipo: 'balotaje', nombre: 'Balotaje 2023', cargo: 'Presidente', url: DINE(2023) },
  { fecha: '2025-10-26', tipo: 'generales', nombre: 'Generales 2025', cargo: 'Legislativas', url: 'https://www.argentina.gob.ar/noticias/elecciones-legislativas-2025-el-proceso-electoral-en-numeros' },
];
const VENTANA = 30; // días corridos antes y después

// ---------- Fuentes ----------
async function bcra(id, desde) {
  const datos = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await fetch(`https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/${id}?desde=${desde}&hasta=${hoyIso}&limit=1000&offset=${offset}`, { headers: { ...HEADERS, Accept: 'application/json' } });
    if (!r.ok) throw new Error(`BCRA serie ${id}: ${r.status}`);
    const det = (await r.json()).results?.[0]?.detalle ?? [];
    datos.push(...det);
    if (det.length < 1000) break;
  }
  return datos.map((d) => [d.fecha, Number(d.valor)]).filter(([, v]) => Number.isFinite(v)).sort((a, b) => a[0].localeCompare(b[0]));
}

async function mep() {
  const r = await fetch('https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa', { headers: HEADERS });
  if (!r.ok) throw new Error(`ArgentinaDatos: ${r.status}`);
  const j = await r.json();
  // La API repite el último valor en fines de semana y feriados: se dejan solo los días en que cambió o los hábiles
  return j.map((d) => [d.fecha, Number(d.venta)]).filter(([f, v]) => Number.isFinite(v) && ![0, 6].includes(new Date(`${f}T12:00:00Z`).getUTCDay()))
    .sort((a, b) => a[0].localeCompare(b[0]));
}

const MESES = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
async function fed() {
  const url = 'https://www.federalreserve.gov/monetarypolicy/openmarket.htm';
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`Reserva Federal: ${r.status}`);
  const html = await r.text();
  const cambios = [];
  // Cada año es un <h4>AAAA</h4> seguido de su tabla
  const bloques = html.split(/<h4>(\d{4})<\/h4>/);
  for (let i = 1; i < bloques.length; i += 2) {
    const anio = bloques[i];
    const tabla = bloques[i + 1].split('</table>')[0];
    for (const fila of tabla.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
      const celdas = [...fila.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
      if (celdas.length < 4) continue;
      const [mesTxt, dia] = celdas[0].split(/\s+/);
      if (!MESES[mesTxt]) continue;
      const fecha = `${anio}-${String(MESES[mesTxt]).padStart(2, '0')}-${String(parseInt(dia, 10)).padStart(2, '0')}`;
      const [min, max] = celdas[3].split('-').map(Number);
      const sube = Number(celdas[1]) || 0;
      const baja = Number(celdas[2]) || 0;
      cambios.push({ fecha, cambio_pb: sube - baja, rango: celdas[3], min, max: max ?? min });
    }
  }
  cambios.sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (cambios.length < 20) throw new Error('Reserva Federal: la tabla trajo muy pocos cambios (¿cambió la página?)');
  return { url, cambios };
}

// ---------- Cálculos ----------
const masDias = (f, n) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ultimoHasta = (serie, f) => { let v = null; for (const p of serie) { if (p[0] <= f) v = p; else break; } return v; };
const primeroDesde = (serie, f) => serie.find((p) => p[0] >= f) ?? null;
const recorte = (serie, desde, hasta) => serie.filter(([f]) => f >= desde && f <= hasta);
const redondear = (v, d = 4) => Math.round(v * 10 ** d) / 10 ** d;

const [oficial, badlar, mepSerie, fedDatos] = await Promise.all([bcra(5, '2011-01-01'), bcra(7, '2011-01-01'), mep(), fed()]);
console.log(`Oficial ${oficial.length} · BADLAR ${badlar.length} · MEP ${mepSerie.length} (desde ${mepSerie[0][0]}) · Fed ${fedDatos.cambios.length} cambios`);

function resumen(serie, eleccion, pct) {
  // Base: último dato antes del día de la elección (las elecciones son en domingo)
  const base = ultimoHasta(serie, masDias(eleccion, -1));
  if (!base || base[0] < masDias(eleccion, -7)) return null;
  const dia1 = primeroDesde(serie, masDias(eleccion, 1));
  const fin = ultimoHasta(serie, masDias(eleccion, VENTANA));
  const inicio = ultimoHasta(serie, masDias(eleccion, -VENTANA));
  const v = (p) => (p ? (pct ? redondear(p[1] / base[1] - 1) : redondear(p[1] - base[1], 2)) : null);
  // antes: cuánto se movió en los 30 días previos (de -30 días a la víspera); después: de la víspera a +1 día hábil y a +30 días
  const previo = inicio ? (pct ? redondear(base[1] / inicio[1] - 1) : redondear(base[1] - inicio[1], 2)) : null;
  return { base: base[1], antes: previo, dia_siguiente: dia1 && dia1[0] <= masDias(eleccion, 7) ? v(dia1) : null, despues: fin && fin[0] > eleccion ? v(fin) : null };
}

const elecciones = ELECCIONES.filter((e) => masDias(e.fecha, 1) <= hoyIso).map((e) => {
  const desde = masDias(e.fecha, -VENTANA);
  const hasta = masDias(e.fecha, VENTANA);
  const m = recorte(mepSerie, desde, hasta);
  return {
    ...e,
    series: {
      oficial: recorte(oficial, desde, hasta),
      mep: m.length > 10 ? m : null,
      badlar: recorte(badlar, desde, hasta).map(([f, v]) => [f, redondear(v / 100, 5)]),
    },
    resumen: {
      oficial: resumen(oficial, e.fecha, true),
      mep: m.length > 10 ? resumen(mepSerie, e.fecha, true) : null,
      badlar: resumen(badlar.map(([f, v]) => [f, v]), e.fecha, false), // en puntos porcentuales de TNA
    },
  };
});

// BADLAR semanal desde 2015 para ver junto a la Fed
const semana = (f) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const porSemana = new Map();
for (const p of badlar.filter(([f]) => f >= '2015-01-01')) porSemana.set(semana(p[0]), p);
const badlarSemanal = [...porSemana.values()].map(([f, v]) => [f, redondear(v / 100, 5)]);
if (badlarSemanal.at(-1)[0] !== badlar.at(-1)[0]) badlarSemanal.push([badlar.at(-1)[0], redondear(badlar.at(-1)[1] / 100, 5)]);

// Tasa de la Fed como serie escalonada (techo del rango) desde 2015
const DESDE_FED = '2015-01-01';
const cambios = fedDatos.cambios;
const vigente = ultimoHasta(cambios.map((c) => [c.fecha, c.max]), DESDE_FED);
const fedSerie = [[DESDE_FED, vigente ? vigente[1] / 100 : null]];
for (const c of cambios.filter((c) => c.fecha > DESDE_FED)) {
  fedSerie.push([masDias(c.fecha, -1), fedSerie.at(-1)[1]]); // escalón
  fedSerie.push([c.fecha, c.max / 100]);
}
fedSerie.push([hoyIso, fedSerie.at(-1)[1]]);

await writeFile(SALIDA, JSON.stringify({
  actualizado: hoyIso,
  ventana_dias: VENTANA,
  fuentes: {
    fed: { nombre: 'Reserva Federal de EE.UU., cambios del rango objetivo de la tasa de fondos federales', url: fedDatos.url },
    oficial: { nombre: 'BCRA, tipo de cambio mayorista (Com. A 3500)', url: 'https://www.bcra.gob.ar/PublicacionesEstadisticas/Principales_variables.asp' },
    badlar: { nombre: 'BCRA, tasa BADLAR de bancos privados', url: 'https://www.bcra.gob.ar/PublicacionesEstadisticas/Principales_variables.asp' },
    mep: { nombre: 'ArgentinaDatos, dólar MEP (bolsa). Fuente no oficial', url: 'https://argentinadatos.com/', desde: mepSerie[0][0] },
    elecciones: { nombre: 'Dirección Nacional Electoral', url: 'https://www.argentina.gob.ar/dine/resultados-electorales' },
  },
  fed: {
    cambios: cambios.filter((c) => c.fecha >= '2008-01-01'),
    serie: fedSerie,
    ultimo: cambios.at(-1),
  },
  badlar_semanal: badlarSemanal,
  // BADLAR diaria desde 2011, para el histórico interactivo de la sección Elecciones
  badlar_diaria: badlar.map(([f, v]) => [f, redondear(v / 100, 5)]),
  // Dólar oficial (A 3500) desde 2011 y MEP desde oct-2018, para el histórico interactivo
  oficial_diaria: oficial.map(([f, v]) => [f, redondear(v, 2)]),
  mep_diaria: mepSerie.map(([f, v]) => [f, redondear(v, 2)]),
  elecciones,
}));
console.log(`Listo: ${SALIDA} · ${elecciones.length} elecciones`);
for (const e of elecciones) console.log(e.nombre, JSON.stringify(e.resumen));

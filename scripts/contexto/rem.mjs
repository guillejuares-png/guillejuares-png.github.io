// REM vs. datos oficiales (Mercado): lo que esperaba el mercado y lo que pasó, para la inflación y el dólar oficial.
// Fuentes oficiales:
//  - BCRA, Relevamiento de Expectativas de Mercado (REM), planilla «REM Resultados históricos» (mediana de los participantes)
//  - INDEC vía BCRA: inflación mensual (serie 27) e interanual (serie 28)
//  - BCRA: tipo de cambio mayorista Com. A 3500 (serie 5); se usa el promedio de cada mes, que es lo que pronostica el REM
// Comparaciones:
//  - «Un mes antes»: para cada mes, lo que esperaba el REM hecho el mes anterior.
//  - «Un año antes»: lo que esperaba el REM de hace 12 meses para los 12 meses siguientes (inflación interanual y
//    dólar promedio del mes), contra lo que pasó.
// Uso: node scripts/contexto/rem.mjs  →  src/data/rem.json (guarda una copia de la planilla en datos/rem/)

import ExcelJS from 'exceljs';
import { mkdir, writeFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CARPETA = join(RAIZ, 'datos', 'rem');
const PLANILLA = join(CARPETA, 'relevamiento-expectativas-mercado-historico.xlsx');
const SALIDA = join(RAIZ, 'src', 'data', 'rem.json');
const URL_REM = 'https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/informes/relevamiento-expectativas-mercado-historico.xlsx';
const PAGINA_REM = 'https://www.bcra.gob.ar/PublicacionesEstadisticas/Relevamiento_Expectativas_de_Mercado.asp';
const API = 'https://api.bcra.gob.ar/estadisticas/v4.0/monetarias';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; web-corto-plazo)' };
const DESDE = '2016-06-01';
const VAR_IPC = 'Precios minoristas (IPC nivel general; INDEC)';
const VAR_TC = 'Tipo de cambio nominal';
const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12 };

const hoyIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
const existe = (p) => access(p).then(() => true, () => false);
const mesMas = (m, n) => { const d = new Date(`${m}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };

// ---------- 1. Planilla del REM ----------
await mkdir(CARPETA, { recursive: true });
try {
  const r = await fetch(URL_REM, { headers: HEADERS });
  if (!r.ok) throw new Error(`respondió ${r.status}`);
  const planilla = Buffer.from(await r.arrayBuffer());
  if (planilla.length < 20_000 || planilla.subarray(0, 2).toString() !== 'PK') throw new Error('lo que llegó no es una planilla'); // no pisar la copia buena
  await writeFile(PLANILLA, planilla);
} catch (e) {
  if (!(await existe(PLANILLA))) throw new Error(`No se pudo descargar el REM (${e.message}) y no hay copia guardada.`);
  console.warn(`Aviso: no se pudo descargar el REM (${e.message}); se usa la copia guardada.`);
}
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(PLANILLA);
const hoja = wb.getWorksheet('Base de Datos Completa');
if (!hoja) throw new Error('La planilla del REM cambió: no está la hoja «Base de Datos Completa».');
const fechaDe = (x) => (x instanceof Date ? x.toISOString().slice(0, 10) : String(x ?? ''));
const encabezado = hoja.getRow(2).values.slice(1, 6).map(String);
if (encabezado.join('|') !== 'Fecha de pronóstico|Variable|Referencia|Período|Mediana') throw new Error(`La planilla del REM cambió de columnas: ${encabezado.join(', ')}`);

// mensual[variable][mes del REM][mes pronosticado] = mediana ; anual[variable][mes del REM] = { objetivo, valor }
const mensual = { ipc: new Map(), tc: new Map() };
const anual = { ipc: new Map(), tc: new Map() };
const remsDelMes = new Map(); // mes → fecha del REM (si hubiera dos en un mes, el último)
hoja.eachRow((row, n) => {
  if (n < 3) return;
  const fecha = fechaDe(row.getCell(1).value);
  const variable = row.getCell(2).value;
  const ref = String(row.getCell(3).value ?? '');
  const periodo = row.getCell(4).value;
  const mediana = Number(row.getCell(5).value);
  const clave = variable === VAR_IPC ? 'ipc' : variable === VAR_TC ? 'tc' : null;
  if (!clave || !Number.isFinite(mediana) || fecha < DESDE) return;
  const mesRem = fecha.slice(0, 7);
  if (!remsDelMes.has(mesRem) || remsDelMes.get(mesRem) < fecha) remsDelMes.set(mesRem, fecha);
  const esMensual = (clave === 'ipc' && ref === 'var. % mensual') || (clave === 'tc' && ref === '$/USD');
  if (esMensual && periodo instanceof Date) {
    if (!mensual[clave].has(fecha)) mensual[clave].set(fecha, new Map());
    mensual[clave].get(fecha).set(fechaDe(periodo).slice(0, 7), clave === 'ipc' ? mediana / 100 : mediana);
  }
  const m = /;\s*([a-z]{3})-(\d{2})$/.exec(ref);
  if (m && /^próx\. 12 meses$/i.test(String(periodo).trim())) {
    anual[clave].set(fecha, { objetivo: `20${m[2]}-${String(MESES[m[1]]).padStart(2, '0')}`, valor: clave === 'ipc' ? mediana / 100 : mediana });
  }
});
const ultimoRem = [...remsDelMes.values()].sort().at(-1);
if (!ultimoRem) throw new Error('La planilla del REM no trajo datos.');

// ---------- 2. Datos oficiales ----------
async function serie(id) {
  const datos = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await fetch(`${API}/${id}?desde=${DESDE}&hasta=${hoyIso}&limit=1000&offset=${offset}`, { headers: { ...HEADERS, Accept: 'application/json' } });
    if (!r.ok) throw new Error(`Serie ${id}: la API respondió ${r.status}`);
    const det = (await r.json()).results?.[0]?.detalle ?? [];
    datos.push(...det);
    if (det.length < 1000) break;
  }
  return datos.map((d) => ({ f: d.fecha, v: Number(d.valor) })).filter((d) => Number.isFinite(d.v));
}
const ipcMes = new Map((await serie(27)).map((d) => [d.f.slice(0, 7), d.v / 100]));
const ipcIa = new Map((await serie(28)).map((d) => [d.f.slice(0, 7), d.v / 100]));
const porMes = new Map();
for (const d of await serie(5)) { const m = d.f.slice(0, 7); const a = porMes.get(m) ?? []; a.push(d.v); porMes.set(m, a); }
const mesActual = hoyIso.slice(0, 7);
// promedio del mes solo para meses terminados
const tcProm = new Map([...porMes].filter(([m]) => m < mesActual).map(([m, v]) => [m, v.reduce((s, x) => s + x, 0) / v.length]));

// ---------- 3. Comparaciones ----------
// Un mes antes: para el mes M, el último REM hecho en el mes M−1
function unMesAntes(clave, real, desde) {
  const filas = [];
  const fechas = [...mensual[clave].keys()].sort();
  const porMesRem = new Map(fechas.map((f) => [f.slice(0, 7), f])); // queda el último de cada mes
  for (const [mesRem, fecha] of [...porMesRem].sort()) {
    const objetivo = mesMas(mesRem, 1);
    const esperado = mensual[clave].get(fecha).get(objetivo);
    if (esperado === undefined || objetivo < desde) continue;
    filas.push({ mes: objetivo, rem: fecha, esperado, real: real.get(objetivo) ?? null });
  }
  return filas;
}
// Un año antes: el REM de hace 12 meses, «próximos 12 meses»
function unAnioAntes(clave, real, desde) {
  return [...anual[clave]].sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, x]) => ({ mes: x.objetivo, rem: fecha, esperado: x.valor, real: real.get(x.objetivo) ?? null }))
    .filter((x) => x.mes >= desde);
}

// IPC nacional desde diciembre de 2016 (antes, Gran Buenos Aires); interanual nacional desde diciembre de 2017
const salida = {
  actualizado: hoyIso,
  ultimo_rem: ultimoRem,
  fuente_rem: 'BCRA · Relevamiento de Expectativas de Mercado (REM), mediana',
  url_rem: PAGINA_REM,
  inflacion: {
    mes: unMesAntes('ipc', ipcMes, '2017-01'),
    anio: unAnioAntes('ipc', ipcIa, '2017-12'),
  },
  dolar: {
    mes: unMesAntes('tc', tcProm, '2017-01'),
    anio: unAnioAntes('tc', tcProm, '2017-06'),
  },
};
await writeFile(SALIDA, JSON.stringify(salida));

const ult = (a) => a.filter((x) => x.real !== null).at(-1);
const p = (x) => `${(x * 100).toFixed(1)}%`;
const i1 = ult(salida.inflacion.mes), d1 = ult(salida.dolar.mes);
console.log(`src/data/rem.json actualizado · último REM ${ultimoRem}`);
console.log(`  Inflación ${i1.mes}: esperada ${p(i1.esperado)}, fue ${p(i1.real)} (${salida.inflacion.mes.length} meses)`);
console.log(`  Dólar ${d1.mes}: esperado $${d1.esperado.toFixed(1)}, fue $${d1.real.toFixed(1)} (${salida.dolar.mes.length} meses)`);

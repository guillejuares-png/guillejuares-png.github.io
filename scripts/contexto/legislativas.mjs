// Elecciones legislativas: votos a diputados nacionales de cada agrupación, por provincia, y suma nacional por frente.
// No hay un total nacional oficial (cada provincia vota sus listas), así que la «más votada» es una SUMA PROPIA:
//  1. Se leen los votos por provincia de fuentes oficiales:
//     - escrutinio definitivo de la Dirección Nacional Electoral (datos/elecciones-definitivos/diputados/): 2013 generales,
//       2017 PASO y generales, 2021 PASO y generales;
//     - escrutinio provisorio (https://resultados.mininterior.gob.ar/) donde la DINE no publica el definitivo: PASO 2013 y generales 2025.
//  2. Cada lista provincial se asigna a un frente nacional con las reglas de datos/legislativas-frentes.json
//     (por nombre, más algunas equivalencias anotadas una por una). Lo que no se asigna queda como lista provincial.
//  3. Se suma por frente. PASO: % sobre votos válidos (positivos + blancos). Generales: % sobre votos afirmativos.
// Salida: datos/legislativas-votos.json (votos por provincia, para revisar) y el bloque "legislativas" en
// datos/elecciones-resultados.json.
// Uso: node scripts/contexto/legislativas.mjs
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = join(RAIZ, 'datos', 'elecciones-definitivos', 'diputados');
const API = 'https://resultados.mininterior.gob.ar/api/resultado/totalizado';

// Algunas planillas traen texto UTF-8 leído como Latin-1 (p. ej. «RÃ_x008D_OS» por «RÍOS»): se repara.
const reparar = (s) => {
  const t = s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  if (!/[ÃÂ]/.test(t)) return t;
  const r = Buffer.from(t, 'latin1').toString('utf8');
  return r.includes('�') ? t : r;
};
const limpiar = (s) => reparar(String(s ?? '')).replace(/\s+/g, ' ').trim();
const num = (v) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/\./g, '').replace(',', '.')) || 0);
const valor = (v) => (v && typeof v === 'object' ? (v.result ?? v.text ?? '') : v);
const filas = async (archivo, hoja = 0) => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(archivo);
  const ws = typeof hoja === 'number' ? wb.worksheets[hoja] : wb.getWorksheet(hoja);
  const out = [];
  ws.eachRow((row) => out.push(row.values.slice(1).map(valor)));
  return { out, wb };
};
const nuevo = () => ({ agrupaciones: {}, positivos: 0, blancos: 0 });

// ---- 2013 generales: una hoja por provincia ----
async function leer2013() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(join(DIR, '2013_generales.xlsx'));
  const res = {};
  for (const ws of wb.worksheets) {
    if (['Nacional', 'Legislación'].includes(ws.name)) continue;
    const d = nuevo();
    ws.eachRow((row) => {
      const v = row.values.slice(1).map(valor).filter((x) => x !== undefined && x !== null && String(x).trim() !== '');
      if (v.length < 2 || typeof num(v[1]) !== 'number') return;
      const n = limpiar(v[0]).toUpperCase();
      if (/^ELECTORES|^PORCENTAJE|^TOTAL|^VOTOS NULOS|RECURRIDOS|IMPUGNADOS/.test(n)) return;
      if (n === 'VOTOS POSITIVOS') d.positivos = num(v[1]);
      else if (n === 'VOTOS EN BLANCO') d.blancos = num(v[1]);
      else if (num(v[1]) > 0) d.agrupaciones[n] = num(v[1]);
    });
    res[ws.name] = d;
  }
  return res;
}

// ---- 2017: CSV con todas las provincias (PASO: la fila sin LISTA es el total de la agrupación) ----
async function leer2017(carpeta, paso) {
  const [f] = await readdir(join(DIR, carpeta));
  const txt = new TextDecoder('latin1').decode(await readFile(join(DIR, carpeta, f)));
  const sep = paso ? ',' : ';';
  const res = {};
  for (const linea of txt.split(/\r?\n/).slice(1)) {
    if (!linea.trim()) continue;
    const c = linea.split(sep);
    const dist = limpiar(c[0]);
    const ag = limpiar(c[1]).toUpperCase();
    const lista = paso ? limpiar(c[2]) : '';
    const votos = num(paso ? c[3] : c[2]);
    if (paso && lista) continue;
    const d = (res[dist] ??= nuevo());
    if (/^ELECTORES|^TOTAL|ANULADOS|NULOS|RECURRIDOS|IMPUGNADOS/.test(ag)) continue;
    if (ag === 'VOTOS POSITIVOS') d.positivos = votos;
    else if (ag === 'VOTOS EN BLANCO') d.blancos = votos;
    else d.agrupaciones[ag] = votos;
  }
  return res;
}

// ---- 2021: un Excel por provincia ----
async function leer2021(carpeta, paso) {
  const res = {};
  for (const f of await readdir(join(DIR, carpeta))) {
    const { out } = await filas(join(DIR, carpeta, f));
    const dist = limpiar(out.find((r) => String(r[0] ?? '').startsWith('Distrito:'))[0]).replace('Distrito: ', '');
    const d = nuevo();
    let enTabla = false;
    for (const r of out) {
      if (limpiar(r[0]).startsWith('Número de lista') || limpiar(r[1]) === 'Agrupación Política') { enTabla = true; continue; }
      if (!enTabla) continue;
      const nombre = limpiar(r[1]).toUpperCase();
      const votos = num(r[2]);
      if (!nombre) continue;
      if (nombre === 'VOTOS EN BLANCO') { d.blancos = votos; continue; }
      if (/^VOTOS |^TOTALES/.test(nombre)) continue;
      if (paso) {
        // En PASO, la agrupación aparece como «TOTAL <AGRUPACIÓN>» después de sus listas
        if (nombre.startsWith('TOTAL ')) d.agrupaciones[nombre.slice(6)] = votos;
      } else if (votos > 0) d.agrupaciones[nombre] = votos;
    }
    d.positivos = Object.values(d.agrupaciones).reduce((a, b) => a + b, 0);
    res[dist] = d;
  }
  return res;
}

// ---- Provisorio (API oficial): PASO 2013 y generales 2025 ----
async function leerApi(anio, idEleccion) {
  const res = {};
  for (let id = 1; id <= 24; id++) {
    const r = await fetch(`${API}?a%C3%B1o=${anio}&recuento=Provisorio&idEleccion=${idEleccion}&idCargo=3&idDistrito=${id}`);
    const j = await r.json();
    if (!Array.isArray(j.agrupaciones)) throw new Error(`Sin datos ${anio}/${idEleccion}/${id}`);
    const d = nuevo();
    for (const a of j.agrupaciones) d.agrupaciones[limpiar(a.nombre).toUpperCase()] = (d.agrupaciones[limpiar(a.nombre).toUpperCase()] ?? 0) + a.votos;
    d.positivos = j.positivos ?? Object.values(d.agrupaciones).reduce((a, b) => a + b, 0);
    d.blancos = j.blancos ?? 0;
    res[limpiar(j.Distrito)] = d;
  }
  return res;
}

const ELECCIONES = [
  { fecha: '2013-08-11', paso: true, recuento: 'provisorio', leer: () => leerApi(2013, 1) },
  { fecha: '2013-10-27', paso: false, recuento: 'definitivo', leer: leer2013 },
  { fecha: '2017-08-13', paso: true, recuento: 'definitivo', leer: () => leer2017('x_2017_paso', true) },
  { fecha: '2017-10-22', paso: false, recuento: 'definitivo', leer: () => leer2017('x_2017_generales', false) },
  { fecha: '2021-09-12', paso: true, recuento: 'definitivo', leer: () => leer2021('x_2021_paso', true) },
  { fecha: '2021-11-14', paso: false, recuento: 'definitivo', leer: () => leer2021('x_2021_generales', false) },
  { fecha: '2025-10-26', paso: false, recuento: 'provisorio', leer: () => leerApi(2025, 2) },
];

const votos = {};
for (const e of ELECCIONES) {
  votos[e.fecha] = { paso: e.paso, recuento: e.recuento, distritos: await e.leer() };
  console.log(e.fecha, Object.keys(votos[e.fecha].distritos).length, 'distritos');
}
await writeFile(join(RAIZ, 'datos', 'legislativas-votos.json'), JSON.stringify(votos, null, 1));

// ---- Suma por frente ----
const reglas = JSON.parse(await readFile(join(RAIZ, 'datos', 'legislativas-frentes.json'), 'utf8'));
const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const resumen = {};
for (const [fecha, e] of Object.entries(votos)) {
  const r = reglas.elecciones[fecha];
  const tot = {}; const detalle = {};
  let base = 0;
  for (const [dist, d] of Object.entries(e.distritos)) {
    base += e.paso ? d.positivos + d.blancos : d.positivos;
    for (const [ag, v] of Object.entries(d.agrupaciones)) {
      const n = sinTildes(ag);
      const eq = r.equivalencias.find((q) => sinTildes(dist.toUpperCase()).includes(sinTildes(q.distrito.toUpperCase())) && n === sinTildes(q.agrupacion.toUpperCase()));
      const frente = eq?.frente ?? r.frentes.find((f) => f.patrones.some((p) => new RegExp(p, 'i').test(n)))?.nombre ?? `${ag} (${dist})`;
      tot[frente] = (tot[frente] ?? 0) + v;
      (detalle[frente] ??= []).push(`${dist}: ${ag} (${v})`);
    }
  }
  const orden = Object.entries(tot).sort((a, b) => b[1] - a[1]);
  resumen[fecha] = {
    recuento: e.recuento,
    primero: [orden[0][0], Math.round((orden[0][1] / base) * 10000) / 10000],
    segundo: [orden[1][0], Math.round((orden[1][1] / base) * 10000) / 10000],
    tercero: [orden[2][0], Math.round((orden[2][1] / base) * 10000) / 10000],
  };
  console.log(`\n${fecha} (${e.paso ? 'PASO, % válidos' : 'generales, % afirmativos'})`);
  for (const [f, v] of orden.slice(0, 4)) console.log(`  ${f}: ${(v / base * 100).toFixed(2)}% · ${detalle[f].length} listas`);
  for (const [f] of orden.slice(0, 2)) console.log(`    ${f} ←`, detalle[f].join(' | '));
}
const res = JSON.parse(await readFile(join(RAIZ, 'datos', 'elecciones-resultados.json'), 'utf8'));
for (const [fecha, r] of Object.entries(resumen)) {
  res.resultados[fecha] = { tipo: 'legislativa', recuento: r.recuento, suma_propia: true, primero: r.primero, segundo: r.segundo };
}
await writeFile(join(RAIZ, 'datos', 'elecciones-resultados.json'), JSON.stringify(res, null, 2) + '\n');
console.log('\nListo: datos/elecciones-resultados.json actualizado.');

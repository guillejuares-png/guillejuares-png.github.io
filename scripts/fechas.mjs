// Control de fechas: avisa si una fuente dejó de actualizarse aunque la descarga «funcione».
// Los límites son días corridos y contemplan feriados largos. Si una se pasa, sale con error para que quede marcado.
import { readFile, access } from 'node:fs/promises';
const url = (p) => new URL(`../src/data/${p}.json`, import.meta.url);
const ultimaDe = (s) => s.map((x) => x[0]).sort().at(-1);
const FUENTES = [
  // nombre, archivo, cómo se lee la última fecha, días de tolerancia
  ['CAFCI, fondos', 'fondos-clases', (j) => j.fecha, 7],
  ['BCRA, dólar mayorista', 'bcra', (j) => j.series.dolar_a3500.fecha, 7],
  ['BCRA, TAMAR', 'bcra', (j) => j.series.tamar.fecha, 7],
  ['BCRA, plazo fijo promedio', 'bcra', (j) => j.series.plazo_fijo_promedio.fecha, 7],
  ['BCRA, tasas por banco', 'bcra', (j) => j.plazo_fijo.consultado, 4],
  ['BCRA, plazo fijo UVA', 'plazo-fijo-uva', (j) => j.consultado, 4],
  ['BCRA, plazo fijo en pesos por plazo', 'plazo-fijo-pesos', (j) => j.consultado, 4],
  ['BCRA, plazo fijo en dólares', 'plazo-fijo-usd', (j) => j.consultado, 4],
  ['BCRA, CER', 'referencias', (j) => ultimaDe(j.cer), 7],
  ['INDEC, inflación (mensual)', 'bcra', (j) => j.series.inflacion_mensual.fecha, 55],
  ['BCRA, REM (mensual)', 'rem', (j) => j.ultimo_rem, 50],
  ['Secretaría de Finanzas, licitaciones', 'licitaciones', (j) => j.ultima.fecha, 40],
  ['Dólar MEP (no oficial)', 'contexto', (j) => ultimaDe(j.mep_diaria), 7],
  ['Riesgo país (no oficial)', 'riesgo-pais', (j) => j.ultimo[0], 10],
  ['Titulares', 'research', (j) => (j.leidas > 0 ? j.actualizado : null), 3],
];
const hoy = Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date()));
const viejas = [];
for (const [nombre, archivo, leer, limite] of FUENTES) {
  if (!(await access(url(archivo)).then(() => true, () => false))) continue; // esa sección no existe en esta versión
  let f = null;
  try { f = leer(JSON.parse(await readFile(url(archivo), 'utf8')))?.slice(0, 10) ?? null; } catch { /* sin fecha: se marca abajo */ }
  const dias = f ? Math.round((hoy - Date.parse(f)) / 864e5) : null, mal = !(dias <= limite) || dias === null;
  if (mal) viejas.push(nombre);
  console.log(`  ${mal ? 'ATRASADA' : 'ok      '}  ${nombre.padEnd(38)} ${f ? f.split('-').reverse().join('/') : 'sin fecha'}`);
}
if (viejas.length) { console.error(`Fuentes atrasadas: ${viejas.join(', ')}.`); process.exit(1); }

// Flujos agregados de los fondos comunes de inversión: cuánta plata entró o salió cada día, por tipo de fondo y moneda.
// Lee todo datos/cafci/historial (un archivo por día, desde el 30/11/2026) y genera src/data/flujos.json.
// Flujo neto de una clase ≈ (cuotapartes hoy − ayer) × VCP hoy / 1000 (el VCP de CAFCI es por mil cuotapartes).
// Los valores de cada clase (VCP, patrimonio) vienen en la moneda del fondo según su sección de CAFCI ("Peso Argentina" o
// "Dolar Estadounidense"), aunque la clase diga otra moneda: se suman sin convertir (se verificó contra los totales por categoría).
// El dólar A 3500 del día se guarda solo como referencia.
// Uso: node scripts/cafci/flujos.mjs (después de procesar.mjs y de scripts/bcra/historia.mjs)

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HISTORIAL = join(RAIZ, 'datos', 'cafci', 'historial');
const SALIDA = join(RAIZ, 'src', 'data', 'flujos.json');
const historia = JSON.parse(await readFile(join(RAIZ, 'src', 'data', 'bcra-historia.json'), 'utf8'));

// Dólar A 3500 del día (o el último hábil anterior): se usan los datos diarios de la serie semanal más el último
const dolarPts = historia.series.dolar_a3500.puntos;
const dolar = (f) => {
  let v = dolarPts[0][1];
  for (const [d, x] of dolarPts) { if (d <= f) v = x; else break; }
  return v;
};

// Tipo de fondo según la sección de CAFCI
const tipoDe = (seccion) =>
  /^Mercado de Dinero/.test(seccion) ? 'mm'
    : /^Renta Fija/.test(seccion) ? 'rf'
      : /^Renta Mixta/.test(seccion) ? 'mixta'
        : /^Renta Variable/.test(seccion) ? 'rv'
          : 'otros';
const monedaFondo = (seccion) => (/Dolar/.test(seccion) ? 'USD' : 'ARS');

const TIPOS = {
  mm: 'Money market',
  rf: 'Renta fija',
  mixta: 'Renta mixta',
  rv: 'Renta variable',
  otros: 'Otros (PyMes, infraestructura, retorno total, cerrados)',
};

const archivos = (await readdir(HISTORIAL)).filter((a) => a.endsWith('.json.gz')).sort();
const dias = [];
for (const a of archivos) {
  const d = JSON.parse(gunzipSync(await readFile(join(HISTORIAL, a))).toString('utf8'));
  // Sin día anterior no hay flujo (primer archivo del historial)
  if (!d.anterior) continue;
  const tc = dolar(d.fecha);
  const vacio = () => Object.fromEntries([...Object.keys(TIPOS), 'total'].map((k) => [k, 0]));
  const flujo = { ARS: vacio(), USD: vacio() };
  const patrimonio = { ARS: vacio(), USD: vacio() };
  let clases = 0;
  for (const f of d.filas) {
    if (f.cuotapartes == null || f.cuotapartes_anterior == null || f.vcp == null) continue;
    const mf = monedaFondo(f.seccion);
    const fl = ((f.cuotapartes - f.cuotapartes_anterior) * f.vcp) / 1000;
    const pat = f.patrimonio ?? 0;
    if (!Number.isFinite(fl)) continue;
    const t = tipoDe(f.seccion);
    flujo[mf][t] += fl; flujo[mf].total += fl;
    patrimonio[mf][t] += pat; patrimonio[mf].total += pat;
    clases++;
  }
  const redondear = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
  dias.push({
    fecha: d.fecha, anterior: d.anterior, dolar: tc, clases,
    flujo: { ARS: redondear(flujo.ARS), USD: redondear(flujo.USD) },
    patrimonio: { ARS: redondear(patrimonio.ARS), USD: redondear(patrimonio.USD) },
  });
}

await writeFile(SALIDA, JSON.stringify({
  actualizado: dias.at(-1)?.fecha ?? null,
  inicio_historial: archivos[0]?.slice(0, 10) ?? null,
  fuente: 'CAFCI, planilla diaria (historial propio)',
  tipos: TIPOS,
  dias,
}, null, 1));
console.log(`src/data/flujos.json · ${dias.length} día(s) con flujo, desde ${dias[0]?.fecha} hasta ${dias.at(-1)?.fecha}`);
for (const d of dias) console.log(d.fecha, 'ARS', (d.flujo.ARS.total / 1e9).toFixed(1), 'mil M', '· USD', (d.flujo.USD.total / 1e6).toFixed(1), 'M');

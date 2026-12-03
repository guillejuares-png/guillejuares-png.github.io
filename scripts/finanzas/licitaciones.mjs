// Resultados de las licitaciones del Tesoro (Secretaría de Finanzas, argentina.gob.ar).
// Licencia: Creative Commons Atribución 4.0 (se puede reutilizar citando la fuente).
//  1. Lee las últimas noticias de la Secretaría de Finanzas y toma los "Resultado de la licitación por efectivo".
//  2. De cada una extrae las tablas por instrumento: tasa fija (TEM de corte), CER (precio y TIREA real),
//     TAMAR (margen), dólar linked y duales (precio y TIREA).
//  3. Guarda una copia por licitación en datos/finanzas/licitaciones/ y genera src/data/licitaciones.json
//     con la última licitación y, por cada título, el resultado más reciente.
// Uso: node scripts/finanzas/licitaciones.mjs

import { mkdir, writeFile, readFile, readdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HISTORIAL = join(RAIZ, 'datos', 'finanzas', 'licitaciones');
const SALIDA = join(RAIZ, 'src', 'data', 'licitaciones.json');
const BASE = 'https://www.argentina.gob.ar';
const LISTADO = `${BASE}/economia/finanzas/noticias`;
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; web-corto-plazo)' };
const MAX_LICITACIONES = 8; // ~4 meses: alcanza para tener varios vencimientos en la curva

const MESES = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
const fechaIso = (txt) => {
  const m = String(txt).match(/(\d{1,2})\s+DE\s+([A-ZÁÉÍÓÚa-záéíóú]+)\s+DE\s+(\d{4})/i);
  if (!m) return null;
  const mes = MESES[m[2].toLowerCase()];
  return mes ? `${m[3]}-${String(mes).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};
const texto = (html) => html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#8211;|&ndash;/g, '–').replace(/\s+/g, ' ').trim();
/** "2,20%" → 0.022 ; "$ 1.287,00" → 1287 ; "USD 985,15" → 985.15 */
const numero = (s) => {
  const t = String(s).replace(/[^\d,.-]/g, '');
  if (!t) return null;
  const n = Number(t.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const pct = (s) => (numero(s) === null ? null : numero(s) / 100);
const existe = (p) => access(p).then(() => true, () => false);

async function pedir(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  return r.text();
}

function tablas(html) {
  return [...html.matchAll(/<table[\s\S]*?<\/table>/gi)].map((t) =>
    [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((tr) => [...tr[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => texto(c[1]))),
  );
}

function clasificar(titulo, encabezado) {
  const t = titulo.toUpperCase();
  const e = encabezado.join(' ').toUpperCase();
  if (/DUAL/.test(t)) return 'dual';
  if (/TAMAR/.test(e) || /TASA TAMAR/.test(t)) return 'tamar';
  // Ojo: "CERO CUPÓN" contiene "CER"; hay que buscar la palabra entera o "AJUSTE POR CER"
  if (/VINCULADA AL D[ÓO]LAR|D[ÓO]LAR LINKED/.test(t)) return 'dolar_linked';
  if (/AJUSTE POR CER|\bCER\b/.test(t)) return 'cer';
  if (/TEM DE CORTE|TASA FIJA/.test(e) || /CAPITALIZABLE/.test(t)) return /^BONO/.test(t) ? 'boncap' : 'lecap';
  if (/D[ÓO]LARES ESTADOUNIDENSES/.test(t)) return 'dolares';
  return 'otro';
}

function leerLicitacion(html, url) {
  const cuerpo = texto(html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html);
  const fecha = fechaIso(cuerpo) ?? fechaIso(texto(html));
  const instrumentos = [];
  for (const filas of tablas(html)) {
    const enc = filas[0] ?? [];
    // Tablas por instrumento: el encabezado dice "TÍTULOS", "INSTRUMENTOS A TASA FIJA", "INSTRUMENTO AJUSTADO POR CER"…
    if (!/T[IÍ]TULO|INSTRUMENTO/i.test(enc[0] ?? '') || /Cantidad de Ofertas/i.test(filas.flat().join(' '))) continue;
    const col = (re) => enc.findIndex((h) => re.test(h));
    const iTem = col(/TEM de corte/i), iPrecio = col(/Precio de corte/i), iMargen = col(/Margen de corte/i), iTir = col(/TIREA/i);
    const iVnoAdj = col(/VNO Adjudicado/i), iVe = col(/Valor Efectivo Adjudicado/i);
    for (const f of filas.slice(1)) {
      const titulo = f[0] ?? '';
      const ticker = titulo.match(/\(([A-Z0-9]{3,6})\s*[-–]/)?.[1] ?? titulo.match(/\(([A-Z0-9]{3,6})\)/)?.[1];
      if (!ticker) continue;
      const tipo = clasificar(titulo, enc);
      const tirea = iTir >= 0 ? pct(f[iTir]) : null;
      let tem = iTem >= 0 ? pct(f[iTem]) : null;
      // En las reaperturas de tasa fija se informa el precio, no la TEM: se deriva de la TIREA publicada
      const temDerivada = tem === null && (tipo === 'lecap' || tipo === 'boncap') && tirea !== null;
      if (temDerivada) tem = Math.pow(1 + tirea, 30 / 365) - 1;
      instrumentos.push({
        ticker, tipo, titulo,
        nuevo: /nueva\)|nuevo\)|- nueva|– nueva/i.test(titulo),
        moneda: /USD/.test(f[iVnoAdj] ?? '') ? 'USD' : 'ARS',
        vencimiento: fechaIso(titulo),
        tem, tem_derivada: temDerivada,
        precio: iPrecio >= 0 ? numero(f[iPrecio]) : null,
        margen: iMargen >= 0 ? pct(f[iMargen]) : null,
        tirea,
        vno_adjudicado: iVnoAdj >= 0 ? numero(f[iVnoAdj]) : null,
        ve_adjudicado: iVe >= 0 ? numero(f[iVe]) : null,
      });
    }
  }
  const total = cuerpo.match(/ofertas por un total de valor efectivo de \$\s*([\d.,]+)\s*billones[\s\S]*?adjudic[oó] un total de valor efectivo \$\s*([\d.,]+)\s*billones/i);
  return {
    fecha, url, fuente: 'Secretaría de Finanzas',
    ofertado_billones: total ? numero(total[1]) : null,
    adjudicado_billones: total ? numero(total[2]) : null,
    instrumentos,
  };
}

// ---------- 1. Últimas licitaciones ----------
const urls = [];
for (const pag of [0, 1, 2]) {
  const html = await pedir(pag ? `${LISTADO}?page=${pag}` : LISTADO);
  for (const m of html.matchAll(/href="(\/noticias\/resultado-de-la-licitacion-por-efectivo[^"]*)"/gi)) if (!urls.includes(m[1])) urls.push(m[1]);
  if (urls.length >= MAX_LICITACIONES) break;
}
if (!urls.length) throw new Error('No se encontraron resultados de licitaciones en la página de la Secretaría de Finanzas. ¿Cambió el sitio?');

await mkdir(HISTORIAL, { recursive: true });
const licitaciones = [];
for (const ruta of urls.slice(0, MAX_LICITACIONES)) {
  const url = BASE + ruta;
  const lic = leerLicitacion(await pedir(url), url);
  if (!lic.fecha || !lic.instrumentos.length) { console.warn(`Aviso: no pude leer ${url}`); continue; }
  const archivo = join(HISTORIAL, `${lic.fecha}.json`);
  if (!(await existe(archivo))) await writeFile(archivo, JSON.stringify(lic, null, 1));
  licitaciones.push(lic);
}
// Sumar las que ya estaban en el historial (las más viejas dejan de aparecer en el listado)
for (const f of (await readdir(HISTORIAL)).filter((f) => f.endsWith('.json'))) {
  const lic = JSON.parse(await readFile(join(HISTORIAL, f), 'utf8'));
  if (!licitaciones.some((l) => l.fecha === lic.fecha)) licitaciones.push(lic);
}
licitaciones.sort((a, b) => b.fecha.localeCompare(a.fecha));

// ---------- 2. Último resultado de cada título que todavía no venció ----------
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
const porTicker = new Map();
for (const lic of licitaciones) {
  for (const i of lic.instrumentos) {
    if (porTicker.has(i.ticker) || (i.vencimiento && i.vencimiento <= hoy)) continue;
    porTicker.set(i.ticker, { ...i, fecha_licitacion: lic.fecha, url: lic.url });
  }
}

const salida = {
  actualizado: new Date().toISOString(),
  fuente: 'Secretaría de Finanzas · Resultados de licitaciones del Tesoro',
  licencia: 'Creative Commons Atribución 4.0 (argentina.gob.ar)',
  url_fuente: `${BASE}/economia/finanzas/licitaciones`,
  ultima: licitaciones[0],
  licitaciones: licitaciones.map((l) => ({ fecha: l.fecha, url: l.url, adjudicado_billones: l.adjudicado_billones })),
  instrumentos: [...porTicker.values()].sort((a, b) => (a.vencimiento ?? '').localeCompare(b.vencimiento ?? '')),
};
await writeFile(SALIDA, JSON.stringify(salida, null, 2) + '\n');

console.log(`src/data/licitaciones.json · ${licitaciones.length} licitaciones (última: ${licitaciones[0].fecha}) · ${porTicker.size} títulos vigentes`);
for (const i of salida.instrumentos) {
  const dato = i.tem !== null ? `TEM ${(i.tem * 100).toFixed(2)}%` : i.margen !== null ? `margen ${(i.margen * 100).toFixed(2)}%` : `TIREA ${((i.tirea ?? 0) * 100).toFixed(2)}%`;
  console.log(`  ${i.ticker.padEnd(6)} ${i.tipo.padEnd(12)} vence ${i.vencimiento} · ${dato} · licitación ${i.fecha_licitacion}`);
}

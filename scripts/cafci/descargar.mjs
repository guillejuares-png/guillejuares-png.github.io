// Descarga la planilla diaria de CAFCI y la guarda en datos/cafci/planillas/.
// Uso: node scripts/cafci/descargar.mjs
// Si la planilla de esa fecha ya está guardada, no hace nada.

import { mkdir, writeFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CARPETA = join(RAIZ, 'datos', 'cafci', 'planillas');
const URL_PLANILLA = 'https://api.pub.cafci.org.ar/pb_get'; // botón "Descargar" de cafci.org.ar
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const existe = (p) => access(p).then(() => true, () => false);

const resp = await fetch(URL_PLANILLA, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; web-corto-plazo)' } });
if (!resp.ok) throw new Error(`CAFCI respondió ${resp.status} ${resp.statusText}`);

const tipo = resp.headers.get('content-type') ?? '';
if (!tipo.includes(XLSX)) throw new Error(`Se esperaba un Excel y llegó "${tipo}". No se guarda nada.`);

// El nombre real viene en Content-Disposition: 20261130_Planilla_Diaria_A.xlsx
const disp = resp.headers.get('content-disposition') ?? '';
const nombre = disp.match(/filename="?(\d{8}_Planilla_Diaria_[A-Z]\.xlsx)"?/)?.[1];
if (!nombre) throw new Error(`No se pudo leer la fecha de la planilla (${disp || 'sin nombre'}).`);

const destino = join(CARPETA, nombre);
if (await existe(destino)) {
  console.log(`Ya estaba guardada: ${nombre}`);
} else {
  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.length < 100_000) throw new Error(`La planilla pesa ${buf.length} bytes: parece incompleta. No se guarda.`);
  await mkdir(CARPETA, { recursive: true });
  await writeFile(destino, buf);
  console.log(`Guardada: ${nombre} (${Math.round(buf.length / 1024)} KB)`);
}

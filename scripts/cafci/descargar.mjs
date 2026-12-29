// Descarga la planilla diaria de CAFCI y la guarda en datos/cafci/planillas/.
// Uso: node scripts/cafci/descargar.mjs
// Si la planilla de esa fecha ya está guardada, la reemplaza: CAFCI la sigue completando durante la noche.

import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CARPETA = join(RAIZ, 'datos', 'cafci', 'planillas');
const URL_PLANILLA = 'https://api.pub.cafci.org.ar/pb_get'; // botón "Descargar" de cafci.org.ar
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// A veces CAFCI responde «bien» pero sin el Excel (pasó el 29/12/2026 por unos segundos): se prueba hasta tres veces
let resp;
for (let i = 1; ; i++) {
  resp = await fetch(URL_PLANILLA, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; web-corto-plazo)' } });
  if (!resp.ok) throw new Error(`CAFCI respondió ${resp.status} ${resp.statusText}`);
  const tipo = resp.headers.get('content-type') ?? '';
  if (tipo.includes(XLSX)) break;
  const detalle = (await resp.text()).slice(0, 150);
  if (i === 3) throw new Error(`Se esperaba un Excel y llegó "${tipo}": ${detalle}. No se guarda nada.`);
  console.warn(`  Reintento ${i}: CAFCI mandó "${tipo}" en vez del Excel`);
  await new Promise((r) => setTimeout(r, Number(process.env.ESPERA_CAFCI ?? 20) * 1000));
}

// El nombre real viene en Content-Disposition: 20261130_Planilla_Diaria_A.xlsx
const disp = resp.headers.get('content-disposition') ?? '';
const nombre = disp.match(/filename="?(\d{8}_Planilla_Diaria_[A-Z]\.xlsx)"?/)?.[1];
if (!nombre) throw new Error(`No se pudo leer la fecha de la planilla (${disp || 'sin nombre'}).`);

const destino = join(CARPETA, nombre);
{
  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.length < 100_000) throw new Error(`La planilla pesa ${buf.length} bytes: parece incompleta. No se guarda.`);
  await mkdir(CARPETA, { recursive: true });
  await writeFile(destino, buf);
  console.log(`Guardada: ${nombre} (${Math.round(buf.length / 1024)} KB)`);
}

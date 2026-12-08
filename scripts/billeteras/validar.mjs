// Revisa datos/billeteras.json (carga manual) y, si está bien, lo copia a src/data/billeteras.json para la web.
// Si hay errores, no toca la versión publicada y explica qué corregir.
// Uso: npm run datos:billeteras

import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ENTRADA = join(RAIZ, 'datos', 'billeteras.json');
const SALIDA = join(RAIZ, 'src', 'data', 'billeteras.json');
const CLASES = join(RAIZ, 'src', 'data', 'fondos-clases.json');
const DIAS_VIEJO = 7;

// Sin la marca invisible (BOM) que agregan algunos editores de Windows al guardar
const texto = (await readFile(ENTRADA, 'utf8')).replace(/^﻿/, '');
let datos;
try {
  datos = JSON.parse(texto);
} catch (e) {
  const pos = Number(String(e.message).match(/position (\d+)/)?.[1]);
  const linea = Number.isFinite(pos) ? texto.slice(0, pos).split('\n').length : null;
  console.error(`ERROR: el archivo datos/billeteras.json tiene un error de escritura${linea ? ` cerca de la línea ${linea}` : ''}.`);
  console.error('Revisá comillas, comas (no va coma después del último campo) y que los decimales usen punto.');
  console.error(`Detalle técnico: ${e.message}`);
  process.exit(1);
}

const clases = new Map(JSON.parse(await readFile(CLASES, 'utf8')).clases.map((c) => [c.codigo, c]));
const errores = [];
const avisos = [];
const ids = new Set();
const hoy = new Date().toISOString().slice(0, 10);
const esFecha = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

if (!Array.isArray(datos.billeteras)) errores.push('Falta la lista "billeteras".');
for (const [i, b] of (datos.billeteras ?? []).entries()) {
  const quien = `"${b.nombre ?? `billetera n.º ${i + 1}`}"`;
  const err = (m) => errores.push(`${quien}: ${m}`);
  if (!b.id || !/^[a-z0-9-]+$/.test(b.id)) err('el "id" tiene que ser corto, en minúsculas, sin espacios ni tildes (ej. "naranja-x").');
  if (ids.has(b.id)) err(`el id "${b.id}" está repetido.`);
  ids.add(b.id);
  if (!b.nombre) err('falta el "nombre".');
  if (typeof b.activa !== 'boolean') err('"activa" tiene que ser true o false, sin comillas.');
  if (!['ARS', 'USD'].includes(b.moneda)) err('"moneda" tiene que ser "ARS" o "USD".');
  if (!['fondo', 'cuenta_remunerada'].includes(b.tipo)) err('"tipo" tiene que ser "fondo" o "cuenta_remunerada".');
  if (b.tna_publicada !== null && (typeof b.tna_publicada !== 'number' || b.tna_publicada <= 0 || b.tna_publicada > 2)) {
    err(`"tna_publicada" va como decimal: 24% se escribe 0.24 (encontré ${JSON.stringify(b.tna_publicada)}).`);
  }
  if (b.tope !== null && (typeof b.tope !== 'number' || b.tope <= 0)) err('"tope" tiene que ser un número sin puntos (ej. 1000000) o null.');
  if (b.verificado !== null && !esFecha(b.verificado)) err('"verificado" tiene que ser una fecha como "2026-12-07" o null.');
  if (b.verificado && b.verificado > hoy) err(`"verificado" (${b.verificado}) es una fecha futura.`);

  if (b.tna_hasta != null && (typeof b.tna_hasta !== 'number' || b.tna_hasta <= 0 || b.tna_hasta > 2)) {
    err(`"tna_hasta" va como decimal: 24% se escribe 0.24 (encontré ${JSON.stringify(b.tna_hasta)}).`);
  }
  if (b.tipo === 'fondo' && b.codigo_cafci === null) {
    avisos.push(b.tna_publicada !== null && b.verificado
      ? `${quien}: no tiene "codigo_cafci": entra al ranking con la tasa publicada, no con lo que rindió en CAFCI.`
      : `${quien}: no tiene "codigo_cafci" ni tasa publicada: se muestra aparte, fuera del ranking.`);
  } else if (b.tipo === 'fondo') {
    const c = clases.get(b.codigo_cafci);
    if (!c) err(`no encontré el código CAFCI ${b.codigo_cafci} entre los fondos money market. Revisalo en la ficha del fondo.`);
    else if (!c.categoria.startsWith('money_market')) avisos.push(`${quien}: el fondo ${c.nombre} no es money market.`);
  }
  if (b.tipo === 'cuenta_remunerada' && b.activa && (b.tna_publicada === null || !b.verificado)) {
    avisos.push(`${quien}: es cuenta remunerada pero le falta "tna_publicada" o "verificado": se muestra aparte, fuera del ranking.`);
  }
  if (b.activa && b.verificado) {
    const dias = Math.round((Date.parse(hoy) - Date.parse(b.verificado)) / 86_400_000);
    if (dias > DIAS_VIEJO) avisos.push(`${quien}: el dato tiene ${dias} días. Conviene revisarlo.`);
  }
  if (b.activa && (b.tna_publicada !== null) && !b.fuente_url) avisos.push(`${quien}: cargaste una tasa sin "fuente_url".`);
}

for (const a of avisos) console.warn(`Aviso: ${a}`);
if (errores.length) {
  console.error(`\nHay ${errores.length} ${errores.length === 1 ? 'error' : 'errores'} en datos/billeteras.json. La web sigue con la versión anterior.`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}

const publicadas = datos.billeteras.filter((b) => b.activa);
await writeFile(SALIDA, JSON.stringify({ revisado: hoy, billeteras: publicadas }, null, 2) + '\n');
console.log(`OK: ${publicadas.length} billeteras activas publicadas en src/data/billeteras.json.`);

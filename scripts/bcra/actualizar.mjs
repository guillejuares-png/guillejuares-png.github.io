// Datos oficiales del BCRA (incluye la inflación del INDEC que el BCRA republica).
//  1. Series de la API "Estadísticas Monetarias y principales variables v4.0" (pública, sin clave).
//  2. Comparador de plazos fijos online (la tabla de bcra.gob.ar/plazos-fijos-online/).
//     El BCRA no guarda historial de esta tabla: se guarda una copia por día en datos/bcra/plazos-fijos/.
// Genera src/data/bcra.json, que lee la web.
// Uso: node scripts/bcra/actualizar.mjs

import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CARPETA_PF = join(RAIZ, 'datos', 'bcra', 'plazos-fijos');
const SALIDA = join(RAIZ, 'src', 'data', 'bcra.json');
const API = 'https://api.bcra.gob.ar/estadisticas/v4.0/monetarias';
const COMPARADOR = 'https://www.bcra.gob.ar/api/endpoints/plazos-fijos.php';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; web-corto-plazo)', Accept: 'application/json' };

// Series que usa la web. `escala`: los porcentajes vienen como 22.5 → se guardan como 0.225.
const SERIES = {
  dolar_a3500: { id: 5, nombre: 'Dólar oficial mayorista (Com. A 3500)', escala: 1, fuente: 'BCRA' },
  dolar_minorista: { id: 4, nombre: 'Dólar minorista (promedio vendedor)', escala: 1, fuente: 'BCRA' },
  inflacion_mensual: { id: 27, nombre: 'Inflación mensual (IPC)', escala: 0.01, fuente: 'INDEC (vía BCRA)' },
  inflacion_interanual: { id: 28, nombre: 'Inflación interanual (IPC)', escala: 0.01, fuente: 'INDEC (vía BCRA)' },
  inflacion_esperada_12m: { id: 29, nombre: 'Inflación esperada a 12 meses (REM, mediana)', escala: 0.01, fuente: 'BCRA (REM)' },
  tamar: { id: 44, nombre: 'TAMAR, bancos privados (TNA)', escala: 0.01, fuente: 'BCRA' },
  badlar: { id: 7, nombre: 'BADLAR, bancos privados (TNA)', escala: 0.01, fuente: 'BCRA' },
  plazo_fijo_promedio: { id: 12, nombre: 'Tasa promedio de plazo fijo a 30 días (TNA)', escala: 0.01, fuente: 'BCRA' },
  plazo_fijo_usd_promedio: { id: 1193, nombre: 'Tasa promedio de plazo fijo en dólares (TNA)', escala: 0.01, fuente: 'BCRA' },
  // RIX: pases a 1 día entre agentes del MAE (mayorista). Referencia del mercado de dinero; NO es la caución bursátil.
  rix: { id: 150, nombre: 'Tasa de pases entre agentes a 1 día (RIX, TNA)', escala: 0.01, fuente: 'BCRA' },
};

const iso = (d) => d.toISOString().slice(0, 10);
const hoy = new Date();
const hoyIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(hoy);

async function pedirJson(url) {
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  return r.json();
}

// ---------- 1. Series ----------
const desde = iso(new Date(hoy.getTime() - 100 * 86_400_000)); // alcanza para 2-3 datos mensuales
const series = {};
for (const [clave, s] of Object.entries(SERIES)) {
  const j = await pedirJson(`${API}/${s.id}?desde=${desde}&hasta=${hoyIso}`);
  const datos = (j.results?.[0]?.detalle ?? [])
    .map((d) => ({ fecha: d.fecha, valor: Number(d.valor) * s.escala }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  if (!datos.length) throw new Error(`La serie ${s.id} (${s.nombre}) no trajo datos.`);
  const ultimo = datos[0];
  // Valor de hace ~7 días (para series diarias) o del período anterior (mensuales)
  const objetivo = new Date(Date.parse(ultimo.fecha) - 7 * 86_400_000).toISOString().slice(0, 10);
  const anterior = s.id === 27 || s.id === 28 || s.id === 29 ? datos[1] : datos.find((d) => d.fecha <= objetivo);
  series[clave] = {
    id: s.id, nombre: s.nombre, fuente: s.fuente,
    valor: ultimo.valor, fecha: ultimo.fecha,
    anterior: anterior ? { valor: anterior.valor, fecha: anterior.fecha } : null,
  };
}

// ---------- 2. Comparador de plazos fijos ----------
const pf = await pedirJson(COMPARADOR);
if (!pf.success || !Array.isArray(pf.top10)) throw new Error('El comparador de plazos fijos cambió de formato.');
const limpiar = (b, grupo) => ({
  codigo: b.codigo,
  entidad: String(b.entidad).trim(),
  grupo, // 'top10' = 10 bancos con más depósitos; 'otros' = informan tasa para no clientes
  tna_clientes: b.tasa_con_relacion > 0 ? b.tasa_con_relacion / 100 : null,
  tna_no_clientes: b.tasa_sin_relacion > 0 ? b.tasa_sin_relacion / 100 : null,
  web: b.web || null,
});
const bancos = [...pf.top10.map((b) => limpiar(b, 'top10')), ...(pf.otros ?? []).map((b) => limpiar(b, 'otros'))];
const fuera = bancos.filter((b) => [b.tna_clientes, b.tna_no_clientes].some((t) => t !== null && (t < 0.01 || t > 2)));
if (fuera.length) throw new Error(`Tasas fuera de rango en el comparador: ${fuera.map((b) => b.entidad).join(', ')}`);

await mkdir(CARPETA_PF, { recursive: true });
await writeFile(join(CARPETA_PF, `${hoyIso}.json`), JSON.stringify({ consultado: hoyIso, bancos }, null, 1));

// Copia de hace ~7 días, para mostrar cambios de tasa
const copias = (await readdir(CARPETA_PF)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const hace7 = new Date(Date.parse(hoyIso) - 7 * 86_400_000).toISOString().slice(0, 10);
const copiaAnterior = copias.filter((f) => f.slice(0, 10) <= hace7).at(-1);
const anteriores = copiaAnterior
  ? new Map(JSON.parse(await readFile(join(CARPETA_PF, copiaAnterior), 'utf8')).bancos.map((b) => [b.codigo, b]))
  : null;
for (const b of bancos) {
  const a = anteriores?.get(b.codigo);
  b.semana_anterior = a ? { tna_clientes: a.tna_clientes, tna_no_clientes: a.tna_no_clientes } : null;
}

const salida = {
  actualizado: new Date().toISOString(),
  series,
  plazo_fijo: {
    consultado: hoyIso,
    base_semana_anterior: copiaAnterior?.slice(0, 10) ?? null,
    fuente: 'BCRA · Comparador de plazos fijos online',
    url_fuente: 'https://www.bcra.gob.ar/plazos-fijos-online/',
    condiciones: 'TNA para $100.000 a 30 días, plazo fijo online intransferible',
    bancos,
  },
};
await writeFile(SALIDA, JSON.stringify(salida, null, 2) + '\n');

const p = (x) => `${(x * 100).toFixed(2)}%`;
console.log(`src/data/bcra.json actualizado (${hoyIso})`);
for (const s of Object.values(series)) console.log(`  ${s.nombre}: ${s.id === 5 || s.id === 4 ? s.valor.toFixed(2) : p(s.valor)} (${s.fecha})`);
const mejor = Math.max(...bancos.map((b) => b.tna_no_clientes ?? 0));
console.log(`  Plazo fijo: ${bancos.length} bancos · mejor tasa para no clientes ${p(mejor)}`);

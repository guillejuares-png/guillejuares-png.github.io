// Historia de las series del BCRA para la sección Mercado (gráficos de contexto).
// API "Estadísticas Monetarias v4.0" del BCRA (pública, sin clave). Incluye la inflación del INDEC que el BCRA republica.
// Genera src/data/bcra-historia.json. Uso: node scripts/bcra/historia.mjs
// Las series diarias se guardan con un dato por semana (el último de cada semana) para que el archivo sea liviano.

import { writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SALIDA = join(RAIZ, 'src', 'data', 'bcra-historia.json');
const API = 'https://api.bcra.gob.ar/estadisticas/v4.0/monetarias';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; web-corto-plazo)', Accept: 'application/json' };
const DESDE = '2024-01-01';

// `escala`: los porcentajes vienen como 22.5 → se guardan como 0.225. `semanal`: un dato por semana.
const SERIES = {
  dolar_a3500: { id: 5, nombre: 'Dólar oficial mayorista (Com. A 3500)', unidad: 'pesos', escala: 1, semanal: true },
  reservas: { id: 1, nombre: 'Reservas internacionales del BCRA', unidad: 'millones de US$', escala: 1, semanal: true },
  depositos_usd_privados: { id: 108, nombre: 'Depósitos en dólares del sector privado', unidad: 'millones de US$', escala: 1, semanal: true },
  tamar: { id: 44, nombre: 'TAMAR, bancos privados', unidad: 'TNA', escala: 0.01, semanal: true },
  badlar: { id: 7, nombre: 'BADLAR, bancos privados', unidad: 'TNA', escala: 0.01, semanal: true },
  plazo_fijo_promedio: { id: 12, nombre: 'Plazo fijo a 30 días, promedio', unidad: 'TNA', escala: 0.01, semanal: true },
  inflacion_mensual: { id: 27, nombre: 'Inflación mensual (IPC, INDEC)', unidad: 'mensual', escala: 0.01, semanal: false },
  // Desde 2011 para el gráfico por gobierno (Mercado). Los meses no confiables se marcan en la página, no acá.
  inflacion_mensual_larga: { id: 27, nombre: 'Inflación mensual (IPC, INDEC), desde 2011', unidad: 'mensual', escala: 0.01, semanal: false, desde: '2011-01-01' },
  inflacion_esperada_12m: { id: 29, nombre: 'Inflación esperada a 12 meses (REM)', unidad: 'anual', escala: 0.01, semanal: false },
};

const hoyIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());

async function pedir(id, desde = DESDE) {
  // La API pagina: se piden bloques hasta traer todo el período
  const datos = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await fetch(`${API}/${id}?desde=${desde}&hasta=${hoyIso}&limit=1000&offset=${offset}`, { headers: HEADERS });
    if (!r.ok) throw new Error(`Serie ${id}: la API respondió ${r.status}`);
    const j = await r.json();
    const det = j.results?.[0]?.detalle ?? [];
    datos.push(...det);
    if (det.length < 1000) break;
  }
  return datos;
}

// Lunes de la semana de una fecha AAAA-MM-DD (para agrupar por semana)
const semana = (f) => {
  const d = new Date(`${f}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

const salida = { actualizado: hoyIso, desde: DESDE, fuente: 'BCRA, API de Estadísticas Monetarias v4.0', series: {} };
for (const [clave, s] of Object.entries(SERIES)) {
  const crudos = (await pedir(s.id, s.desde))
    .map((d) => ({ f: d.fecha, v: Number(d.valor) * s.escala }))
    .filter((d) => Number.isFinite(d.v))
    .sort((a, b) => a.f.localeCompare(b.f));
  if (crudos.length < 5) throw new Error(`La serie ${s.id} (${s.nombre}) trajo muy pocos datos.`);
  let puntos = crudos;
  if (s.semanal) {
    const porSemana = new Map();
    for (const d of crudos) porSemana.set(semana(d.f), d); // queda el último dato de cada semana
    puntos = [...porSemana.values()];
    if (puntos.at(-1).f !== crudos.at(-1).f) puntos.push(crudos.at(-1));
  }
  salida.series[clave] = {
    id: s.id, nombre: s.nombre, unidad: s.unidad, ultimo: crudos.at(-1),
    puntos: puntos.map((d) => [d.f, Math.round(d.v * 1e6) / 1e6]),
  };
  // El dólar también se guarda día por día (últimos 400 días): es la referencia de los fondos dólar linked
  if (clave === 'dolar_a3500') salida.series[clave].diario = crudos.slice(-280).map((d) => [d.f, d.v]);
  console.log(`${clave}: ${crudos.length} datos (${puntos.length} en el gráfico), último ${crudos.at(-1).f} = ${crudos.at(-1).v}`);
}

await writeFile(SALIDA, JSON.stringify(salida));
console.log(`Listo: ${SALIDA}`);

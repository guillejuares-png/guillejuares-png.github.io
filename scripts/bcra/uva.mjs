// Plazo fijo UVA: valor de la UVA, tasa promedio del sistema y lo que cada banco informa al BCRA.
// Fuentes oficiales:
//   - BCRA, API de estadísticas monetarias v4: serie 31 (UVA) y 1227 (tasa de plazo fijo UVA, promedio del sistema)
//   - BCRA, API del Régimen Informativo de Transparencia: productos de plazo fijo que declara cada banco
// Uso: npm run datos:uva  →  src/data/plazo-fijo-uva.json

import { writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SALIDA = join(RAIZ, 'src', 'data', 'plazo-fijo-uva.json');
const API = 'https://api.bcra.gob.ar/estadisticas/v4.0/monetarias';
const TRANSPARENCIA = 'https://api.bcra.gob.ar/transparencia/v1.0/PlazosFijos';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; web-corto-plazo)', Accept: 'application/json' };

// La API informa el plazo mínimo como un código. Equivalencias obtenidas cruzando registros idénticos
// con el archivo CSV del mismo régimen (PFIJO.CSV del BCRA), que lo trae en texto.
const PLAZO_CODIGO = { 1: 30, 2: 60, 3: 90, 4: 180, 5: 360 };

const hoyIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
const dias = (iso, n) => new Date(Date.parse(iso) - n * 86_400_000).toISOString().slice(0, 10);

async function pedirJson(url) {
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  return r.json();
}
async function serie(id, desde) {
  const j = await pedirJson(`${API}/${id}?desde=${desde}&hasta=${hoyIso}&limit=3000`);
  const d = (j.results?.[0]?.detalle ?? []).map((x) => ({ fecha: x.fecha, valor: Number(x.valor) }));
  if (!d.length) throw new Error(`La serie ${id} no trajo datos.`);
  return d.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// ---------- 1. Valor de la UVA ----------
const uva = await serie(31, dias(hoyIso, 400));
// El BCRA publica la UVA por adelantado (se conoce el valor de los próximos días): se toma el de hoy.
const hastaHoy = uva.filter((d) => d.fecha <= hoyIso);
const actual = hastaHoy.at(-1);
const valorAl = (fecha) => hastaHoy.filter((d) => d.fecha <= fecha).at(-1) ?? null;
const v30 = valorAl(dias(actual.fecha, 30));
const v365 = valorAl(dias(actual.fecha, 365));
const variacion = (a) => (a ? actual.valor / a.valor - 1 : null);

// ---------- 2. Tasa promedio del sistema ----------
const prom = (await serie(1227, dias(hoyIso, 60))).at(-1);

// ---------- 3. Lo que informa cada banco ----------
const t = await pedirJson(TRANSPARENCIA);
if (!Array.isArray(t.results)) throw new Error('La API de transparencia cambió de formato.');
const esUva = (r) => /UVA/i.test(`${r.nombreCompleto} ${r.nombreCorto}`);
const esPrecancelable = (r) => /PRECANC|PREC\b|CANC/i.test(`${r.nombreCompleto} ${r.nombreCorto}`);

// Ofertas pensadas para montos muy grandes no se muestran (mismo criterio que "mínimo alto" en fondos)
const MONTO_MAXIMO = 10_000_000;
const altos = new Set();
const porBanco = new Map();
for (const r of t.results.filter(esUva)) {
  const plazo = PLAZO_CODIGO[r.plazoMinimoInvertirDias] ?? null;
  const tea = Number(r.tasaEfectivaAnualMinima);
  if (!Number.isFinite(tea) || tea < 0 || tea > 50) continue; // dato inválido: se descarta
  if ((r.montoMinimoInvertir ?? 0) > MONTO_MAXIMO) { altos.add(r.descripcionEntidad.trim()); continue; }
  const b = porBanco.get(r.codigoEntidad) ?? {
    codigo: r.codigoEntidad,
    entidad: String(r.descripcionEntidad).trim(),
    fecha: r.fechaInformacion,
    filas: [],
  };
  if (r.fechaInformacion > b.fecha) b.fecha = r.fechaInformacion;
  b.filas.push({ tipo: esPrecancelable(r) ? 'precancelable' : 'comun', plazo, tea: tea / 100, monto: r.montoMinimoInvertir ?? null, canal: r.canalConstitucion });
  porBanco.set(r.codigoEntidad, b);
}

// Por banco y tipo: la mayor tasa informada y el plazo mínimo más corto
const resumen = (filas) => {
  if (!filas.length) return null;
  const mejor = [...filas].sort((a, b) => b.tea - a.tea)[0];
  const plazos = filas.map((f) => f.plazo).filter((p) => p !== null);
  const montos = filas.map((f) => f.monto).filter((m) => m !== null);
  return {
    tea: mejor.tea,
    plazo_de_esa_tasa: mejor.plazo,
    plazo_minimo: plazos.length ? Math.min(...plazos) : null,
    monto_minimo: montos.length ? Math.min(...montos) : null,
  };
};
const bancos = [...porBanco.values()]
  .map((b) => ({
    codigo: b.codigo,
    entidad: b.entidad,
    fecha_informacion: b.fecha,
    comun: resumen(b.filas.filter((f) => f.tipo === 'comun')),
    precancelable: resumen(b.filas.filter((f) => f.tipo === 'precancelable')),
    canales: [...new Set(b.filas.map((f) => f.canal).filter(Boolean))],
  }))
  .sort((a, b) => Math.max(b.comun?.tea ?? -1, b.precancelable?.tea ?? -1) - Math.max(a.comun?.tea ?? -1, a.precancelable?.tea ?? -1) || a.entidad.localeCompare(b.entidad));

const salida = {
  consultado: hoyIso,
  uva: {
    fecha: actual.fecha,
    valor: actual.valor,
    var_30d: variacion(v30),
    desde_30d: v30?.fecha ?? null,
    var_12m: variacion(v365),
    desde_12m: v365?.fecha ?? null,
    fuente: 'BCRA · Unidad de valor adquisitivo (serie 31)',
    url_fuente: 'https://www.bcra.gob.ar/estadisticas-indicadores/principales-variables/',
  },
  promedio: {
    fecha: prom.fecha,
    tasa: prom.valor / 100,
    fuente: 'BCRA · Tasa de interés de depósitos a plazo fijo UVA (serie 1227)',
  },
  bancos,
  excluidos_minimo_alto: [...altos].filter((e) => ![...porBanco.values()].some((b) => b.entidad === e)),
  monto_maximo: MONTO_MAXIMO,
  fuente_bancos: 'BCRA · Régimen Informativo de Transparencia (lo que cada banco declara)',
  url_fuente_bancos: 'https://www.bcra.gob.ar/regimen-de-transparencia/',
  // Texto ordenado "Depósitos e inversiones a plazo" del BCRA (última comunicación incorporada: "A" 8479, al 11/09/26)
  normativa: {
    texto: 'Depósitos e inversiones a plazo (texto ordenado al 11/09/2026)',
    url: 'https://www.bcra.gob.ar/archivos/Pdfs/Texord/t-depinv.pdf',
    plazo_minimo: 90, // punto 1.12.3
    precancelable_plazo_minimo: 90, // punto 2.3.1.2 (personas humanas)
    precancelable_desde_dia: 30, // punto 2.3.2
  },
};
await writeFile(SALIDA, JSON.stringify(salida, null, 2) + '\n');

const p = (x) => (x === null ? 'Sin dato' : `${(x * 100).toFixed(2)}%`);
console.log(`src/data/plazo-fijo-uva.json actualizado (${hoyIso})`);
console.log(`  UVA ${actual.valor} (${actual.fecha}) · 30 días ${p(salida.uva.var_30d)} · 12 meses ${p(salida.uva.var_12m)}`);
console.log(`  Promedio del sistema ${p(salida.promedio.tasa)} (${prom.fecha}) · ${bancos.length} bancos informan plazo fijo UVA`);

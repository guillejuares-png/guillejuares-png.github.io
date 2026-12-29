// Procesa las planillas diarias de CAFCI.
//  1. Cada planilla de datos/cafci/planillas/ que todavía no se procesó se pasa a
//     datos/cafci/historial/AAAA-MM-DD.json (una fila por clase, modelo de la spec §7.2).
//  2. Con el último día del historial genera, para la web:
//     - src/data/fondos.json: resumen (mejores clases por categoría, flujos, exclusiones; reglas de la spec §5.2.1)
//     - src/data/fondos-clases.json: todas las clases de las categorías, para el ranking, el comparador y las fichas
// Uso: node scripts/cafci/procesar.mjs

import { readdir, readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import ExcelJS from 'exceljs';

// El historial se guarda comprimido (.json.gz): ~10 veces menos espacio
const guardarHistorial = (ruta, datos) => writeFile(ruta, gzipSync(JSON.stringify(datos)));
const leerHistorial = async (ruta) => JSON.parse(gunzipSync(await readFile(ruta)).toString('utf8'));

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PLANILLAS = join(RAIZ, 'datos', 'cafci', 'planillas');
const HISTORIAL = join(RAIZ, 'datos', 'cafci', 'historial');
const SALIDA = join(RAIZ, 'src', 'data', 'fondos.json');
const SALIDA_CLASES = join(RAIZ, 'src', 'data', 'fondos-clases.json');
const SALIDA_RV = join(RAIZ, 'src', 'data', 'fondos-renta-variable.json');

// ---------- Reglas de calidad (spec §5.2.1). Ajustables. ----------
const REGLAS = {
  patrimonioMinimo: { ARS: 1_000_000_000, USD: 1_000_000 }, // USD: provisorio, decisión abierta #3
  minimoInversionMaximo: { ARS: 1_000_000, USD: 10_000 }, // por encima = clase institucional
  atipicoMensual: 0.15, // más de 15% en ~30 días en fondos de corto plazo
  atipicoDiario: 0.01, // un salto de más de 1% en un solo día (todas las categorías son de corto plazo)
  mejoresPorCategoria: 5,
};

// Categorías de la web a partir de la planilla (corto y mediano plazo). La planilla no distingue CER / tasa fija /
// dólar linked dentro de renta fija: eso queda para cuando sumemos otra fuente.
const CATEGORIAS = {
  money_market_clasico: { nombre: 'Money market clásico', moneda: 'ARS', cumple: (f) => f.seccion === 'Mercado de Dinero Peso Argentina' && f.tipo_dinero === 'Clásico' },
  money_market_dinamico: { nombre: 'Money market dinámico', moneda: 'ARS', cumple: (f) => f.seccion === 'Mercado de Dinero Peso Argentina' && f.tipo_dinero === 'Dinámico' },
  // id histórico «renta_fija_t1» (lo usan enlaces): desde dic-2026 incluye también las clases con rescate en el día (T+0)
  renta_fija_t1: { nombre: 'Renta fija en pesos, corto plazo (T+0 y T+1)', moneda: 'ARS', cumple: (f) => f.seccion === 'Renta Fija Peso Argentina' && f.horizonte === 'Cor' && f.plazo_rescate_dias <= 1 },
  renta_fija_mediano: { nombre: 'Renta fija en pesos, mediano plazo', moneda: 'ARS', cumple: (f) => f.seccion === 'Renta Fija Peso Argentina' && f.horizonte === 'Med' && f.plazo_rescate_dias <= 3 },
  money_market_usd: { nombre: 'Money market en dólares', moneda: 'USD', cumple: (f) => /^Mercado de Dinero Dolar/.test(f.seccion) },
  renta_fija_usd_corto: { nombre: 'Renta fija en dólares, corto plazo', moneda: 'USD', cumple: (f) => /^Renta Fija Dolar/.test(f.seccion) && f.horizonte === 'Cor' },
};

const existe = (p) => access(p).then(() => true, () => false);
const valor = (c) => {
  let v = c.value;
  if (v && typeof v === 'object') v = v.result ?? v.richText?.map((t) => t.text).join('') ?? null;
  return v === '' ? null : v;
};
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
/** "30/11/26" → "2026-11-30" */
const isoDesdeCorta = (s) => {
  const m = String(s ?? '').match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
  return m ? `20${m[3]}-${m[2]}-${m[1]}` : null;
};
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const monedaWeb = (m) => (m === 'USD' || m === 'USB' ? 'USD' : 'ARS');

// ---------- 1. Planilla → historial ----------
async function leerPlanilla(ruta) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(ruta);
  const ws = wb.worksheets[0];

  // Fila 9: fechas de comparación de cada columna de variación
  const enc = ws.getRow(9);
  const fechas = {
    anterior: isoDesdeCorta(valor(enc.getCell(7))),
    base_mes: isoDesdeCorta(valor(enc.getCell(10))),
    base_anio: isoDesdeCorta(valor(enc.getCell(11))),
    base_12m: isoDesdeCorta(valor(enc.getCell(12))),
  };
  if (!fechas.anterior || !fechas.base_mes) throw new Error(`${ruta}: no se encontraron las fechas del encabezado (fila 9). ¿Cambió el formato?`);

  const filas = [];
  let seccion = null;
  for (let i = 10; i <= ws.rowCount; i++) {
    const r = ws.getRow(i);
    const c1 = valor(r.getCell(1));
    const c5 = valor(r.getCell(5));
    if (!c1) continue;
    // Desde acá vienen fondos que no suscriben, en liquidación y notas: no se usan
    if (/^Fondos Liquidos, con rescate|^Fondos Iliquidos|^Fondos en Proceso/.test(c1)) break;
    if (!c5) { seccion = String(c1).trim(); continue; }

    const nombre = String(c1).trim();
    const [fondo, clase] = nombre.includes(' - Clase ') ? nombre.split(' - Clase ') : [nombre, null];
    const pct = (k) => (num(valor(r.getCell(k))) === null ? null : num(valor(r.getCell(k))) / 100);
    filas.push({
      fecha: isoDesdeCorta(c5),
      fondo: fondo.trim(),
      clase: clase?.trim() ?? null,
      nombre,
      codigo_cafci: num(valor(r.getCell(21))),
      seccion,
      horizonte: valor(r.getCell(4)),
      tipo_dinero: valor(r.getCell(46)),
      moneda: valor(r.getCell(37)), // moneda de la clase: ARS, USD o USB (dólar billete)
      sociedad_gerente: valor(r.getCell(24)),
      sociedad_depositaria: valor(r.getCell(18)),
      vcp: num(valor(r.getCell(6))), // por cada mil cuotapartes
      vcp_anterior: num(valor(r.getCell(7))),
      cuotapartes: num(valor(r.getCell(13))),
      cuotapartes_anterior: num(valor(r.getCell(14))),
      patrimonio: num(valor(r.getCell(15))),
      patrimonio_anterior: num(valor(r.getCell(16))),
      rend_dia: pct(8),
      rend_mes: pct(10),
      rend_ytd: pct(11),
      rend_12m: pct(12),
      honorarios_sg: num(valor(r.getCell(31))),
      honorarios_sd: num(valor(r.getCell(32))),
      gastos: num(valor(r.getCell(33))),
      comision_ingreso: num(valor(r.getCell(30))),
      comision_rescate: num(valor(r.getCell(34))),
      plazo_rescate_dias: num(valor(r.getCell(38))),
      minimo_inversion: num(valor(r.getCell(44))),
      calificacion: valor(r.getCell(20)),
      solo_calificados: valor(r.getCell(47)) === 'Si',
    });
  }
  return { fechas, filas };
}

await mkdir(HISTORIAL, { recursive: true });
const planillas = (await readdir(PLANILLAS).catch(() => [])).filter((f) => /^\d{8}_Planilla_Diaria_[A-Z]\.xlsx$/.test(f)).sort();
// En la nube la carpeta de planillas arranca vacía: si hoy no se pudo bajar, alcanza con el historial
if (!planillas.length && !(await readdir(HISTORIAL)).length) throw new Error('No hay planillas. Corré primero: npm run datos:descargar');

for (const archivo of planillas) {
  const dia = `${archivo.slice(0, 4)}-${archivo.slice(4, 6)}-${archivo.slice(6, 8)}`;
  const destino = join(HISTORIAL, `${dia}.json.gz`);
  // CAFCI completa la planilla del día durante la noche: la última se vuelve a leer y reemplaza a la guardada solo si trae más clases al día
  const guardada = (await existe(destino)) ? await leerHistorial(destino) : null;
  if (guardada && archivo !== planillas.at(-1)) continue;
  const { fechas, filas } = await leerPlanilla(join(PLANILLAS, archivo));
  const alDia = (l) => l.filter((f) => f.vcp && f.fecha === dia).length;
  if (guardada && alDia(filas) <= alDia(guardada.filas)) { console.log(`Sin cambios: ${dia} ya tenía ${alDia(guardada.filas)} clases al día (la planilla trae ${alDia(filas)})`); continue; }
  await guardarHistorial(destino, { fecha: dia, fuente: archivo, ...fechas, filas });
  console.log(`Historial: ${dia}.json.gz (${filas.length} clases)`);
}

// La nube guarda primero la planilla, aparte del resto de las fuentes: node scripts/cafci/procesar.mjs --solo-historial
if (process.argv.includes('--solo-historial')) process.exit(0);

// ---------- 2. Último día → src/data/fondos.json ----------
const dias = (await readdir(HISTORIAL)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(f)).sort();
const ultimo = await leerHistorial(join(HISTORIAL, dias.at(-1)));
const hoy = ultimo.fecha;

/** Busca en el historial el día más cercano a `objetivo` días atrás (tolerancia ±4). */
async function diaHistorial(objetivo) {
  let mejor = null;
  for (const f of dias) {
    const d = f.slice(0, 10);
    const dist = Math.abs(diasEntre(d, hoy) - objetivo);
    if (d < hoy && dist <= 4 && (!mejor || dist < mejor.dist)) mejor = { d, dist };
  }
  if (!mejor) return null;
  const h = await leerHistorial(join(HISTORIAL, `${mejor.d}.json.gz`));
  return { fecha: mejor.d, vcp: new Map(h.filas.map((f) => [f.codigo_cafci, f.vcp])) };
}
const hace7 = await diaHistorial(7);

const exclusiones = {};
const revisar = [];

// "Rendimiento del mes": CAFCI lo mide desde el último día del mes anterior. A principio de mes eso son
// muy pocos días (el 1/12 compara contra el 30/11: 1 día). En ese caso se encadena con el rendimiento del
// mes anterior completo, que está en el historial del día de cierre: (1 + mes anterior) × (1 + lo que va del mes) − 1.
let diasMes = diasEntre(ultimo.base_mes, hoy);
if (diasMes < 20) {
  const archivoCierre = join(HISTORIAL, `${ultimo.base_mes}.json.gz`);
  if (await existe(archivoCierre)) {
    const cierre = await leerHistorial(archivoCierre);
    const previo = new Map(cierre.filas.filter((f) => f.fecha === cierre.fecha && f.rend_mes !== null).map((f) => [f.codigo_cafci, f.rend_mes]));
    for (const f of ultimo.filas) {
      const p = previo.get(f.codigo_cafci);
      f.rend_mes = p !== undefined && f.rend_mes !== null ? (1 + p) * (1 + f.rend_mes) - 1 : null;
    }
    console.log(`Rendimiento del mes encadenado: ${cierre.base_mes} → ${ultimo.base_mes} → ${hoy}`);
    ultimo.base_mes = cierre.base_mes;
    diasMes = diasEntre(cierre.base_mes, hoy);
  } else {
    console.warn(`Aviso: el período del mes tiene solo ${diasMes} días y no está en el historial el día ${ultimo.base_mes} para completarlo.`);
  }
}

// ---------- Clases que CAFCI publica con un día hábil de atraso ----------
// Algunas gestoras (por ejemplo Galicia con Fima, o Patagonia con Pionero) informan la cuotaparte un día después:
// en la planilla del día aparecen con el valor del día hábil anterior y SIN rendimientos (CAFCI los deja vacíos).
// Se aceptan si el atraso es de exactamente un día hábil, y sus rendimientos se calculan con el historial propio
// (valor de la cuotaparte en cada fecha). Si falta el valor de la fecha de inicio de un período, queda "Sin dato".
const vcpPorFecha = new Map(); // codigo → Map(fecha → vcp), con la fecha real de cada dato
for (const archivo of dias) {
  const h = archivo === dias.at(-1) ? ultimo : await leerHistorial(join(HISTORIAL, archivo));
  for (const f of h.filas) {
    if (!f.vcp || !f.fecha) continue;
    if (!vcpPorFecha.has(f.codigo_cafci)) vcpPorFecha.set(f.codigo_cafci, new Map());
    vcpPorFecha.get(f.codigo_cafci).set(f.fecha, f.vcp);
  }
}
const atrasadas = [];
for (const f of ultimo.filas) {
  if (f.fecha !== ultimo.anterior || !f.vcp) continue;
  const serie = vcpPorFecha.get(f.codigo_cafci) ?? new Map();
  const desde = (fecha) => (fecha && serie.get(fecha) ? f.vcp / serie.get(fecha) - 1 : null);
  const previa = [...serie.keys()].filter((d) => d < f.fecha).sort().at(-1);
  f.atrasada = true;
  f.rend_dia = previa && diasEntre(previa, f.fecha) <= 5 ? desde(previa) : null;
  f.rend_mes = desde(ultimo.base_mes);
  f.rend_ytd = desde(ultimo.base_anio);
  f.rend_12m = desde(ultimo.base_12m);
  atrasadas.push(f);
}
if (atrasadas.length) console.log(`Clases con dato del día hábil anterior (${ultimo.anterior}): ${atrasadas.length}`);

/** Devuelve el motivo por el que una clase queda fuera del ranking, o null si es válida. */
function motivoExclusion(f) {
  const mon = monedaWeb(f.moneda);
  if (f.fecha !== hoy && !f.atrasada) return 'Sin dato del día ni del anterior';
  if (!f.vcp || f.rend_dia === 0) return 'Cuotaparte sin cambios';
  if (f.solo_calificados) return 'Solo inversores calificados';
  if (/institucional/i.test(f.nombre)) return 'Clase institucional';
  if ((f.minimo_inversion ?? 0) > REGLAS.minimoInversionMaximo[mon]) return 'Mínimo de inversión alto (institucional)';
  if ((f.patrimonio ?? 0) < REGLAS.patrimonioMinimo[mon]) return 'Patrimonio chico';
  if (f.rend_mes === null && !f.atrasada) return 'Sin rendimiento del mes';
  if (Math.abs(f.rend_mes) > REGLAS.atipicoMensual) {
    revisar.push({ nombre: f.nombre, codigo_cafci: f.codigo_cafci, rend_mes: f.rend_mes, motivo: 'Valor atípico' });
    return 'Valor atípico (para revisar)';
  }
  if (Math.abs(f.rend_dia ?? 0) > REGLAS.atipicoDiario) {
    revisar.push({ nombre: f.nombre, codigo_cafci: f.codigo_cafci, rend_dia: f.rend_dia, motivo: 'Salto diario' });
    return 'Salto diario (para revisar)';
  }
  return null;
}

/** "Santander Asset Management G.F.C.I.S.A." → "Santander Asset Management" */
// CAFCI escribe "Mercado Pago Asset Managemet": se corrige al mostrarlo
const gestoraCorta = (s) => String(s ?? '').replace(/\s+(S\.\s?A\.|S\.\s?G\.|G\.\s?F\.|S\.A\.U\.).*$/, '').replace(/\bManagemet\b/, 'Management').trim();
/** Flujo neto del día ≈ (cuotapartes hoy − ayer) × VCP hoy (VCP por mil cuotapartes) */
const flujoDia = (f) =>
  f.fecha === hoy && f.cuotapartes != null && f.cuotapartes_anterior != null
    ? ((f.cuotapartes - f.cuotapartes_anterior) * f.vcp) / 1000
    : null;

const categorias = {};
const clasesSalida = [];
for (const [id, cat] of Object.entries(CATEGORIAS)) {
  const todas = ultimo.filas.filter((f) => cat.cumple(f) && monedaWeb(f.moneda) === cat.moneda);
  const motivos = new Map(todas.map((f) => [f, motivoExclusion(f)]));
  for (const m of motivos.values()) if (m) exclusiones[m] = (exclusiones[m] ?? 0) + 1;
  const validas = todas.filter((f) => !motivos.get(f));

  const flujo = todas.reduce((s, f) => s + (flujoDia(f) ?? 0), 0);
  const patrimonio = todas.filter((f) => f.fecha === hoy).reduce((s, f) => s + (f.patrimonio ?? 0), 0);

  // Flujos por gestora (todas las clases con dato del día, válidas o no: es plata que entra o sale)
  const porGestora = new Map();
  for (const f of todas) {
    const fl = flujoDia(f);
    if (fl === null) continue;
    const g = gestoraCorta(f.sociedad_gerente);
    const a = porGestora.get(g) ?? { gestora: g, flujo_dia: 0, patrimonio: 0 };
    a.flujo_dia += fl;
    a.patrimonio += f.patrimonio ?? 0;
    porGestora.set(g, a);
  }
  const flujosGestoras = [...porGestora.values()].filter((g) => Math.abs(g.flujo_dia) > 0).sort((a, b) => b.flujo_dia - a.flujo_dia);

  for (const f of todas) {
    const v7 = hace7?.vcp.get(f.codigo_cafci);
    clasesSalida.push({
      codigo: f.codigo_cafci, nombre: f.nombre, fondo: f.fondo, clase: f.clase, categoria: id,
      gestora: gestoraCorta(f.sociedad_gerente), gestora_completa: String(f.sociedad_gerente ?? '').replace(/\bManagemet\b/, 'Management'), depositaria: f.sociedad_depositaria,
      moneda: f.moneda, rescate: f.plazo_rescate_dias, minimo: f.minimo_inversion,
      fecha: f.fecha, atrasada: !!f.atrasada, vcp: f.vcp, patrimonio: f.patrimonio, flujo_dia: flujoDia(f),
      r1d: f.rend_dia, r7d: v7 && f.vcp ? f.vcp / v7 - 1 : null, rmes: f.rend_mes, rytd: f.rend_ytd, r12m: f.rend_12m,
      hon_sg: f.honorarios_sg, hon_sd: f.honorarios_sd, gastos: f.gastos, com_ing: f.comision_ingreso, com_res: f.comision_rescate,
      calificacion: f.calificacion, tipo_dinero: f.tipo_dinero, horizonte: f.horizonte,
      valida: !motivos.get(f), motivo: motivos.get(f) ?? null,
    });
  }

  // Una sola clase por fondo (la que más rindió), ordenadas por rendimiento del mes
  const porFondo = new Map();
  for (const f of validas.filter((v) => v.rend_mes !== null)) {
    const k = `${f.sociedad_gerente}|${f.fondo}`;
    if (!porFondo.has(k) || f.rend_mes > porFondo.get(k).rend_mes) porFondo.set(k, f);
  }
  const mejores = [...porFondo.values()]
    .sort((a, b) => b.rend_mes - a.rend_mes)
    .slice(0, REGLAS.mejoresPorCategoria)
    .map((f) => {
      const v7 = hace7?.vcp.get(f.codigo_cafci);
      return {
        nombre: f.nombre, fondo: f.fondo, clase: f.clase, codigo_cafci: f.codigo_cafci,
        sociedad_gerente: f.sociedad_gerente, sociedad_depositaria: f.sociedad_depositaria,
        moneda: f.moneda, plazo_rescate_dias: f.plazo_rescate_dias, minimo_inversion: f.minimo_inversion,
        patrimonio: f.patrimonio, calificacion: f.calificacion,
        rend_dia: f.rend_dia, rend_mes: f.rend_mes, rend_ytd: f.rend_ytd, rend_12m: f.rend_12m,
        rend_7d: v7 ? f.vcp / v7 - 1 : null,
        honorarios_sg: f.honorarios_sg, honorarios_sd: f.honorarios_sd,
        comision_ingreso: f.comision_ingreso, comision_rescate: f.comision_rescate,
      };
    });

  categorias[id] = {
    nombre: cat.nombre, moneda: cat.moneda,
    clases: todas.length, clases_validas: validas.length,
    patrimonio, flujo_dia: flujo,
    flujos_gestoras: flujosGestoras,
    mejores,
  };
}

// Fechas base de cada período, para pasar rendimientos a TEM y mostrar "desde el …"
const periodos = {
  r1d: { nombre: '1 día', desde: ultimo.anterior, dias: diasEntre(ultimo.anterior, hoy) },
  r7d: hace7 ? { nombre: '7 días', desde: hace7.fecha, dias: diasEntre(hace7.fecha, hoy) } : null,
  rmes: { nombre: '30 días', desde: ultimo.base_mes, dias: diasMes },
  rytd: ultimo.base_anio ? { nombre: 'En el año', desde: ultimo.base_anio, dias: diasEntre(ultimo.base_anio, hoy) } : null,
  r12m: ultimo.base_12m ? { nombre: '12 meses', desde: ultimo.base_12m, dias: diasEntre(ultimo.base_12m, hoy) } : null,
};

await writeFile(SALIDA_CLASES, JSON.stringify({
  fecha: hoy, fecha_anterior: ultimo.anterior, periodos,
  categorias: Object.fromEntries(Object.entries(CATEGORIAS).map(([id, c]) => [id, { nombre: c.nombre, moneda: c.moneda }])),
  clases: clasesSalida,
}) + '\n');

// ---------- 3. Renta variable (aparte: no entra en los rankings de corto plazo) ----------
// Se muestran los rendimientos oficiales de CAFCI a varios plazos (mes, año, 12 meses), sin ranking por rendimiento:
// una clase por fondo (la de mayor patrimonio entre las que puede comprar cualquier persona), ordenadas por tamaño.
// No se aplican los filtros de saltos atípicos: en renta variable los movimientos fuertes son parte del instrumento.
function motivoExclusionRV(f) {
  const mon = monedaWeb(f.moneda);
  if (f.fecha !== hoy && !f.atrasada) return 'Sin dato del día ni del anterior';
  if (!f.vcp) return 'Sin valor de cuotaparte';
  if (f.solo_calificados) return 'Solo inversores calificados';
  if (/institucional/i.test(f.nombre)) return 'Clase institucional';
  if ((f.minimo_inversion ?? 0) > REGLAS.minimoInversionMaximo[mon]) return 'Mínimo de inversión alto (institucional)';
  if ((f.patrimonio ?? 0) < REGLAS.patrimonioMinimo[mon]) return 'Patrimonio chico';
  return null;
}
const renta_variable = {};
const exclusionesRV = {};
for (const [id, mon, re] of [['ARS', 'ARS', /^Renta Variable Peso/], ['USD', 'USD', /^Renta Variable Dolar/]]) {
  const todas = ultimo.filas.filter((f) => re.test(f.seccion) && monedaWeb(f.moneda) === mon);
  const porFondo = new Map();
  for (const f of todas) {
    const m = motivoExclusionRV(f);
    if (m) { exclusionesRV[m] = (exclusionesRV[m] ?? 0) + 1; continue; }
    const k = `${f.sociedad_gerente}|${f.fondo}`;
    if (!porFondo.has(k) || f.patrimonio > porFondo.get(k).patrimonio) porFondo.set(k, f);
  }
  renta_variable[id] = {
    clases: todas.length,
    fondos: [...porFondo.values()].sort((a, b) => b.patrimonio - a.patrimonio).map((f) => ({
      codigo: f.codigo_cafci, fondo: f.fondo, clase: f.clase, gestora: gestoraCorta(f.sociedad_gerente),
      moneda: f.moneda, rescate: f.plazo_rescate_dias, minimo: f.minimo_inversion, patrimonio: f.patrimonio,
      horizonte: f.horizonte, fecha: f.fecha, atrasada: !!f.atrasada, rmes: f.rend_mes, rytd: f.rend_ytd, r12m: f.rend_12m,
    })),
  };
}
await writeFile(SALIDA_RV, JSON.stringify({
  fecha: hoy, fuente: 'CAFCI · Planilla diaria', url_fuente: 'https://www.cafci.org.ar/',
  periodos: { rmes: periodos.rmes, rytd: periodos.rytd, r12m: periodos.r12m },
  reglas: { patrimonioMinimo: REGLAS.patrimonioMinimo, minimoInversionMaximo: REGLAS.minimoInversionMaximo },
  exclusiones: exclusionesRV,
  ...renta_variable,
}, null, 1) + '\n');
console.log(`src/data/fondos-renta-variable.json · pesos: ${renta_variable.ARS.fondos.length} fondos · dólares: ${renta_variable.USD.fondos.length} fondos`);

const salida = {
  fecha: hoy,
  fecha_anterior: ultimo.anterior,
  base_mes: ultimo.base_mes,
  dias_mes: diasMes,
  base_7d: hace7?.fecha ?? null,
  periodos,
  fuente: 'CAFCI · Planilla diaria',
  url_fuente: 'https://www.cafci.org.ar/',
  archivo: ultimo.fuente,
  dias_en_historial: dias.length,
  reglas: REGLAS,
  categorias,
  clases_planilla: ultimo.filas.length, // todas las que publica CAFCI ese día, de cualquier tipo
  exclusiones,
  revisar,
};
await writeFile(SALIDA, JSON.stringify(salida, null, 2) + '\n');

console.log(`\nsrc/data/fondos.json · datos del ${hoy} (mes: ${diasMes} días desde ${ultimo.base_mes}) · ${dias.length} día(s) de historial`);
for (const [id, c] of Object.entries(categorias)) {
  const m = c.mejores[0];
  console.log(`  ${c.nombre}: ${c.clases_validas}/${c.clases} clases válidas · mejor: ${m ? `${m.nombre} (${(m.rend_mes * 100).toFixed(2)}% en ${diasMes} días)` : '—'}`);
}
console.log('  Excluidas:', exclusiones);
if (revisar.length) console.log(`  Para revisar a mano: ${revisar.length}`);

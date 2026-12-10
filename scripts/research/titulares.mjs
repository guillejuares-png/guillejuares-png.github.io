// Research: titulares de medios y comunicados oficiales de las últimas 24 horas.
// Solo se guarda título, medio, hora y enlace (no el texto de las notas): el lector lee la nota en el medio.
// Se usan los canales RSS que cada medio publica para eso; si uno falla, se sigue con los demás.
//
// Para que la sección no sea una lista de 200 títulos:
//  1. Se descartan las notas de servicio rutinarias (ANSES, «dólar hoy minuto a minuto»…): las cotizaciones
//     ya están en el sitio con datos oficiales.
//  2. Se descartan las que sugieren comprar o vender algo («acciones para comprar», «precio objetivo»…).
//  3. Solo quedan las que tratan un tema económico (dólar, tasas, inflación…); el resto (política, interés general) no.
//  4. Se agrupan las notas que cuentan lo mismo (comparten la mayoría de sus palabras clave).
//  5. Orden: primero lo que cubrieron más medios, después lo más reciente.
// Salida: src/data/research.json. Uso: node scripts/research/titulares.mjs
import { writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const UA = 'Rinde-lector-RSS/0.1';
const HORAS = 24;

const MEDIOS = [
  { medio: 'Ámbito', ambito: 'local', url: 'https://www.ambito.com/rss/pages/economia.xml' },
  { medio: 'Ámbito', ambito: 'local', url: 'https://www.ambito.com/rss/pages/finanzas.xml' },
  { medio: 'Infobae', ambito: 'local', url: 'https://www.infobae.com/arc/outboundfeeds/rss/category/economia/' },
  { medio: 'La Nación', ambito: 'local', url: 'https://www.lanacion.com.ar/arc/outboundfeeds/rss/category/economia/' },
  { medio: 'El Cronista', ambito: 'local', url: 'https://www.cronista.com/arc/outboundfeeds/rss/category/economia-politica/' },
  { medio: 'El Cronista', ambito: 'local', url: 'https://www.cronista.com/arc/outboundfeeds/rss/category/finanzas-mercados/' },
  { medio: 'Investing.com', ambito: 'mundo', url: 'https://es.investing.com/rss/news_14.rss' }, // economía
  { medio: 'Investing.com', ambito: 'mundo', url: 'https://es.investing.com/rss/news_1.rss' }, // divisas
  { medio: 'Investing.com', ambito: 'mundo', url: 'https://es.investing.com/rss/news_25.rss' }, // bolsa
];
const OFICIALES = [
  // Solo lo de política monetaria (no aprobaciones de bancos ni sanciones)
  { medio: 'Reserva Federal', url: 'https://www.federalreserve.gov/feeds/press_all.xml', dias: 7, nota: 'en inglés', solo: /FOMC|monetary policy|interest rate|discount rate|minutes|projections|Beige Book/i },
];

// Notas de servicio y rutina
const RUTINA = /anses|cu[aá]ndo cobr|qui[eé]nes cobran|calendario de pagos|minuto a minuto|a cu[aá]nto (cerr|oper|cotiz|abri|est[aá])|(d[oó]lar|euro|real)( blue| oficial| mep| cripto| tarjeta)? hoy|real blue|cotizaci[oó]n (del|de hoy)|precio del (d[oó]lar|euro|oro) hoy|loter[ií]a|quiniela|hor[oó]scopo|c[oó]mo (sacar|tramitar|pedir|consultar)|paso a paso|cu[aá]nto (gano|rinde) (un|el) plazo fijo|contenido patrocinado|tarjeta alimentar|bono extra|\bauh\b|asignaci[oó]n universal|tasa (aeroportuaria|municipal|vial)|c[oó]mo (aliviar|ahorrar|pagar menos)|cu[aá]nto (deb[eé]s|hay que|necesit[aá]s|ten[eé]s que) (invertir|depositar|poner)/i;
// Notas que insinúan una recomendación de inversión
const RECOMIENDA = /para comprar|para invertir|d[oó]nde invertir|en qu[eé] invertir|c[oó]mo invertir|conviene (comprar|invertir|vender)|(comprar|vender) (ahora|ya)|mejor(es)? (inversi[oó]n|acciones|opciones)|recomienda|recomendaci[oó]n|oportunidad de compra|precio objetivo|objetivo de precio|sobreponderar|infraponderar|rebaja (a|la) recomendaci|eleva (a|la) recomendaci|calificaci[oó]n de (compra|venta)|oportunidad(es)?|regalad|top \d|\d+ (acciones|cedears|bonos|criptos)|(el|la|los|las) (cedears?|acci[oó]n|acciones|bonos?|fondos?|criptos?) que (brill|m[aá]s (sub|gan|rind))/i;

// Temas (en orden de prioridad: la nota toma el primero que coincide)
const TEMAS = [
  ['Tasas', /\btasas?\b|plazo fijo|badlar|tamar|cauci[oó]n|\bfed\b|reserva federal|tipos de inter[eé]s/i],
  ['Inflación', /inflaci[oó]n|\bipc\b|precios|canasta b[aá]sica/i],
  ['Dólar', /d[oó]lar|cambiari|\bcepo\b|devaluaci|tipo de cambio|\bmep\b|contado con liqui|\bccl\b|bandas?\b/i],
  ['BCRA y reservas', /\bbcra\b|banco central|reservas|\bswap\b|base monetaria|encajes/i],
  ['Bonos y riesgo país', /riesgo pa[ií]s|\bbonos\b|bono (del tesoro|soberano)|deuda|licitaci[oó]n (del tesoro|de (deuda|letras|bonos))|\blecaps?\b|\bfmi\b|tesoro|vencimientos|default/i],
  ['Acciones', /acciones|merval|wall street|bolsas?\b|s&p|nasdaq|dow jones|cedears?/i],
  ['Actividad y empleo', /actividad|\bpbi\b|\bpib\b|\bemae\b|industria|construcci[oó]n|empleo|desempleo|salarios?|consumo|recesi[oó]n|crecimiento/i],
  ['Fiscal e impuestos', /impuestos?|\barca\b|\bafip\b|recaudaci[oó]n|super[aá]vit|d[eé]ficit|presupuesto|gasto p[uú]blico|retenciones/i],
  ['Mundo', /petr[oó]leo|china|europa|\bbce\b|\btrump\b|aranceles|euro\b|bitcoin|cripto|oro\b/i],
];
// Palabras que indican que una nota local trata de lo que pasa afuera
const ES_MUNDO = /\bfed\b|reserva federal|wall street|ee\.? ?uu|estados unidos|europa|\bbce\b|trump|bitcoin|cripto|tesoro de (ee|estados)|bonos del tesoro (de )?(ee|estados|norteamericano)|s&p|nasdaq|dow jones|petr[oó]leo|aranceles/i;

const des = (s = '') => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const campo = (xml, tag) => des(xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1]);

async function leerCanal(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const xml = await r.text();
  return xml.split(/<item[\s>]/).slice(1).map((it) => ({
    titulo: campo(it, 'title'), url: campo(it, 'link') || campo(it, 'guid'), fecha: new Date(campo(it, 'pubDate')),
  })).filter((i) => i.titulo && i.url && !Number.isNaN(i.fecha.getTime()));
}

// Palabras clave de un título, para comparar notas
const VACIAS = new Set(('de la el en y a o los las del que por con para un una unos unas se al lo su sus es son fue hoy este esta estos estas como ' +
  'qué que cuánto cuanto más mas menos sobre tras ante sin entre ya no si le les ser era hay muy pero desde hasta ' +
  'según cómo dónde cuándo porque así otro otra nuevo nueva va van dijo dice qué tiene tienen').split(' '));
const clave = (t) => new Set(t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9$% ]/g, ' ')
  .split(/\s+/).filter((w) => w.length > 2 && !VACIAS.has(w)).map((w) => w.slice(0, 5))); // raíz corta: «subió» y «suben», «argentino» y «argentina»
const parecido = (a, b) => {
  let c = 0;
  for (const w of a) if (b.has(w)) c++;
  return (c >= 3 && c / Math.min(a.size, b.size) >= 0.4) || (c >= 2 && c / Math.min(a.size, b.size) >= 0.6);
};

// Hechos que se repiten y que cada medio titula distinto: dos notas del mismo hecho van juntas aunque no compartan palabras
const HECHOS = [
  /(\bfed\b|reserva federal).*(tasa|tipos)|(tasa|tipos).*(\bfed\b|reserva federal)|decisi[oó]n de la fed/i,
  /\bswap\b.*china|china.*\bswap\b/i,
  /carta org[aá]nica/i,
  /licitaci[oó]n del tesoro|el tesoro (buscar[aá] )?(renov|adjudic|consigui)/i,
  /\bipc\b|dato de inflaci[oó]n|inflaci[oó]n de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/i,
  /\bemae\b/i,
  /riesgo pa[ií]s/i,
];
// Cada título cuenta para un solo hecho, el primero de la lista que menciona (la Fed antes que el riesgo país)
const hecho = (t) => HECHOS.findIndex((re) => re.test(t));
const mismoHecho = (a, b) => hecho(a) >= 0 && hecho(a) === hecho(b);

const ahora = Date.now();
const notas = [];
const fallas = [];
for (const f of MEDIOS) {
  try {
    for (const n of await leerCanal(f.url)) {
      if (ahora - n.fecha > HORAS * 3600e3 || n.fecha - ahora > 3600e3) continue;
      if (RUTINA.test(n.titulo) || RECOMIENDA.test(n.titulo)) continue;
      const tema = TEMAS.find(([, re]) => re.test(n.titulo))?.[0];
      if (!tema) continue;
      const ambito = f.ambito === 'mundo' || ES_MUNDO.test(n.titulo) ? 'mundo' : 'local';
      if (notas.some((x) => x.url === n.url)) continue;
      notas.push({ ...n, medio: f.medio, tema, ambito, clave: clave(n.titulo) });
    }
  } catch (e) {
    fallas.push(`${f.medio} (${f.url}): ${e.message}`);
  }
}

// Agrupar las notas que cuentan lo mismo
// (si A se parece a B y B a C, las tres van juntas)
notas.sort((a, b) => b.fecha - a.fecha);
const padre = notas.map((_, i) => i);
const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
for (let i = 0; i < notas.length; i++)
  for (let j = i + 1; j < notas.length; j++)
    if (notas[i].ambito === notas[j].ambito && (parecido(notas[i].clave, notas[j].clave) || mismoHecho(notas[i].titulo, notas[j].titulo)))
      padre[raiz(j)] = raiz(i);
const porRaiz = new Map();
notas.forEach((n, i) => porRaiz.set(raiz(i), [...(porRaiz.get(raiz(i)) ?? []), n]));
const grupos = [...porRaiz.values()].map((ns) => ({ ambito: ns[0].ambito, tema: ns[0].tema, notas: ns }));
const medios = (g) => new Set(g.notas.map((n) => n.medio)).size;
const reciente = (g) => Math.max(...g.notas.map((n) => n.fecha));
grupos.sort((a, b) => medios(b) - medios(a) || reciente(b) - reciente(a));

const salida = (g) => {
  // Una nota por medio (la más reciente) y como título del tema, el de la nota más reciente
  const porMedio = [];
  for (const n of [...g.notas].sort((a, b) => b.fecha - a.fecha)) if (!porMedio.some((x) => x.medio === n.medio)) porMedio.push(n);
  return {
    tema: g.tema, titulo: porMedio[0].titulo,
    notas: porMedio.map((n) => ({ medio: n.medio, titulo: n.titulo, url: n.url, fecha: n.fecha.toISOString() })),
  };
};
// Lo que importa: los temas que cubrieron 2 o más medios; después, como mucho 2 por tema y unos pocos más
function elegir(ambito, maxDelDia, maxResto) {
  const gs = grupos.filter((g) => g.ambito === ambito);
  const delDia = gs.filter((g) => medios(g) >= 2).slice(0, maxDelDia);
  const porTema = {};
  const resto = gs.filter((g) => !delDia.includes(g)).filter((g) => (porTema[g.tema] = (porTema[g.tema] ?? 0) + 1) <= 2).slice(0, maxResto);
  return { delDia: delDia.map(salida), resto: resto.map(salida) };
}

const oficiales = [];
for (const f of OFICIALES) {
  try {
    for (const n of (await leerCanal(f.url)).filter((n) => ahora - n.fecha < f.dias * 86400e3 && (!f.solo || f.solo.test(n.titulo))).slice(0, 4))
      oficiales.push({ fuente: f.medio, nota: f.nota, titulo: n.titulo, url: n.url, fecha: n.fecha.toISOString() });
  } catch (e) {
    fallas.push(`${f.medio}: ${e.message}`);
  }
}

const resultado = {
  actualizado: new Date().toISOString(),
  horas: HORAS,
  leidas: notas.length,
  fuentes: [...new Set(MEDIOS.map((m) => m.medio))],
  local: elegir('local', 6, 6),
  mundo: elegir('mundo', 4, 4),
  oficiales,
  fallas,
};
await writeFile(join(RAIZ, 'src', 'data', 'research.json'), JSON.stringify(resultado, null, 1) + '\n');

console.log(`Notas económicas de las últimas ${HORAS} h (sin rutina ni recomendaciones): ${notas.length} · grupos: ${grupos.length}`);
for (const amb of ['local', 'mundo']) {
  const r = resultado[amb];
  console.log(`\n${amb.toUpperCase()} · temas del día`);
  for (const g of r.delDia) console.log(`  [${g.notas.map((n) => n.medio).join(', ')}] (${g.tema}) ${g.titulo}`);
  console.log(`${amb.toUpperCase()} · más titulares`);
  for (const g of r.resto) console.log(`  [${g.notas[0].medio}] (${g.tema}) ${g.titulo}`);
}
console.log('\nOficiales:', oficiales.map((o) => o.titulo).join(' | '));
if (fallas.length) console.log('\nFallaron:', fallas.join('; '));

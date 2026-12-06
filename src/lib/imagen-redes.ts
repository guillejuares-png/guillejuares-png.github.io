// Imagen diaria para redes: el ranking del día en pesos, lista para Instagram.
// Se genera sola en cada publicación (npm run build) con los mismos datos que la página Hoy.
// satori arma la imagen (SVG) y resvg la pasa a PNG.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { SITIO } from '../config';
import { opciones, referencias, actualizado, mes, type Opcion } from './datos';
import { compararConReferencia, TEXTO_REFERENCIA } from './tasas';
import { pct, fechaAR } from './formato';

export type Formato = 'posteo' | 'historia';
export const MEDIDAS: Record<Formato, { ancho: number; alto: number; filas: number }> = {
  posteo: { ancho: 1080, alto: 1350, filas: 5 }, // 4:5, el formato más grande del feed
  historia: { ancho: 1080, alto: 1920, filas: 6 }, // 9:16
};
// Mismo plazo que la página Hoy por defecto: plata que se necesita en hasta 30 días
export const PLAZO_MAX_DIAS = 30;

const C = {
  fondo: '#f8f7f4', tarjeta: '#ffffff', borde: '#ece9e3', texto: '#1a1a1a', suave: '#5e5a66',
  acento: '#0f5e6e', acentoTinte: '#e8f2f3', gana: '#1f5e33', ganaTinte: '#e6f2ea', neutroTinte: '#efedea',
};

// ---------- Datos ----------
// Fondos cuyo rendimiento depende del precio de los bonos (renta fija): no es una tasa, puede bajar o ser negativo
export const esVariable = (o: Opcion) => o.seccion.startsWith('fondos/') && o.riesgo !== 'Bajo';

export function rankingRedes(cantidad: number) {
  const ref = referencias.ARS;
  const filas = opciones
    .filter((o) => o.moneda === 'ARS' && !o.muestra && o.plazo_dias <= PLAZO_MAX_DIAS)
    .sort((a, b) => b.tem - a.tem)
    .slice(0, cantidad)
    .map((o) => ({ ...o, comparacion: compararConReferencia(o.tem, ref.tem) }));
  const fuentes = [...new Set(['INDEC', ...filas.map((f) => f.fuente)])];
  return { filas, ref, fuentes, fecha: actualizado };
}

// Texto sugerido para acompañar la publicación
export function textoSugerido() {
  const { filas, ref, fuentes, fecha } = rankingRedes(MEDIDAS.posteo.filas);
  const lineas = filas.map((f, i) =>
    `${i + 1}. ${f.nombre}: ${pct(f.tem)} mensual (${TEXTO_REFERENCIA[f.comparacion].toLowerCase()} a la inflación)` +
    (esVariable(f) ? '. Ojo: es un fondo de renta fija, su rendimiento varía con el mercado y puede bajar o ser negativo' : ''));
  return [
    `¿Dónde rinde más la plata hoy? (${fechaAR(fecha)})`,
    '',
    `Para plata que vas a necesitar en hasta ${PLAZO_MAX_DIAS} días, en pesos:`,
    ...lineas,
    '',
    `Referencia: inflación de ${mes(ref.fecha)}, ${pct(ref.tem, 1)} mensual (INDEC).`,
    'Rendimiento mensual (TEM). En los fondos es lo que rindieron en el último mes, no lo que van a rendir.',
    '',
    `Fuentes: ${fuentes.join(', ')}.`,
    'Información educativa. No es una recomendación de inversión.',
  ].join('\n');
}

// ---------- Recursos ----------
const RAIZ = process.cwd();
const fuente = (paquete: string, archivo: string) => readFileSync(join(RAIZ, 'node_modules', '@fontsource', paquete, 'files', archivo));
let tipografias: { name: string; data: Buffer; weight: 400 | 500 | 600 | 700 | 800; style: 'normal' }[] | null = null;
function cargarTipografias() {
  tipografias ??= [
    { name: 'Inter', data: fuente('inter', 'inter-latin-400-normal.woff'), weight: 400, style: 'normal' },
    { name: 'Inter', data: fuente('inter', 'inter-latin-500-normal.woff'), weight: 500, style: 'normal' },
    { name: 'Inter', data: fuente('inter', 'inter-latin-600-normal.woff'), weight: 600, style: 'normal' },
    { name: 'Manrope', data: fuente('manrope', 'manrope-latin-700-normal.woff'), weight: 700, style: 'normal' },
    { name: 'Manrope', data: fuente('manrope', 'manrope-latin-800-normal.woff'), weight: 800, style: 'normal' },
  ];
  return tipografias;
}

const TIPOS_IMAGEN: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' };
function logoComoDato(ruta?: string | null) {
  if (!ruta) return null;
  const archivo = join(RAIZ, 'public', ruta.replace(/^\//, ''));
  const ext = ruta.split('.').pop()!.toLowerCase();
  if (!existsSync(archivo) || !TIPOS_IMAGEN[ext] || ext === 'webp') return null; // resvg no lee webp
  return `data:${TIPOS_IMAGEN[ext]};base64,${readFileSync(archivo).toString('base64')}`;
}

const iniciales = (s: string) => s.split(/\s+/).filter((p) => /^[A-ZÁÉÍÓÚÑ0-9]/i.test(p)).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

// ---------- Armado (árbol de elementos para satori, sin JSX) ----------
type Nodo = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: (Nodo | string | null | false)[]): Nodo => ({
  type, props: { style: { display: 'flex', ...style }, children: children.filter((c) => c !== null && c !== false) },
});

// "Money market clásico · en el día"; sin repetir el plazo si ya está en el nombre de la categoría
function detalle(o: Opcion) {
  const tipo = o.tipo.split(' · ')[0];
  if (esVariable(o)) return `${tipo.split(',')[0]} · varía con el mercado`;
  const disp = o.disponibilidad.replace(/^En el día$/, 'en el día');
  return tipo.toLowerCase().includes(disp.toLowerCase()) ? tipo : `${tipo} · ${disp}`;
}

function fila(o: Opcion & { comparacion: 'gana' | 'empata' | 'debajo' }, puesto: number, alto: number): Nodo {
  const logo = logoComoDato(o.logo);
  const lado = Math.round(alto * 0.56);
  const caja = logo
    ? { type: 'img', props: { src: logo, width: lado - 16, height: lado - 16, style: { objectFit: 'contain' } } }
    : h('div', { fontFamily: 'Manrope', fontWeight: 800, fontSize: lado * 0.36, color: C.acento }, iniciales(o.entidad ?? o.nombre));
  const gana = o.comparacion === 'gana';
  return h('div', {
    alignItems: 'center', height: alto, padding: '0 36px', gap: 28,
    background: C.tarjeta, borderRadius: 28, border: `2px solid ${C.borde}`,
  },
    h('div', { width: 44, flexShrink: 0, fontFamily: 'Manrope', fontWeight: 800, fontSize: 40, color: C.acento, justifyContent: 'center' }, String(puesto)),
    h('div', {
      width: lado, height: lado, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      background: logo ? '#ffffff' : C.acentoTinte, borderRadius: 18, border: `2px solid ${C.borde}`, overflow: 'hidden',
    }, caja as Nodo),
    h('div', { flexDirection: 'column', flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 6 },
      h('div', { fontFamily: 'Manrope', fontWeight: 700, fontSize: 34, color: C.texto, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, nombreCorto(o)),
      h('div', { fontSize: 25, color: C.suave, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, detalle(o)),
    ),
    h('div', { flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 },
      h('div', { fontFamily: 'Manrope', fontWeight: 800, fontSize: 48, color: C.texto }, pct(o.tem)),
      h('div', {
        fontSize: 24, fontWeight: 600, padding: '6px 16px', borderRadius: 999,
        color: gana ? C.gana : C.suave, background: gana ? C.ganaTinte : C.neutroTinte,
      }, TEXTO_REFERENCIA[o.comparacion]),
    ),
  );
}

function plantilla(formato: Formato): Nodo {
  const { ancho, alto, filas: cantidad } = MEDIDAS[formato];
  const { filas, ref, fuentes, fecha } = rankingRedes(cantidad);
  const historia = formato === 'historia';
  const altoFila = historia ? 146 : 128;
  const [arriba, abajo] = historia ? [230, 230] : [64, 56]; // en historias, Instagram tapa arriba y abajo
  return h('div', {
    width: ancho, height: alto, flexDirection: 'column', background: C.fondo,
    padding: `${arriba}px 64px ${abajo}px`, fontFamily: 'Inter', color: C.texto,
  },
   h('div', { flexDirection: 'column', width: ancho - 128, height: alto - arriba - abajo },
    // Encabezado
    h('div', { alignItems: 'center', justifyContent: 'space-between' },
      { type: 'img', props: { src: logoMarca(), height: 46, width: Math.round(46 * PROPORCION_MARCA), alt: SITIO.nombre } } as Nodo,
      h('div', { fontSize: 28, fontWeight: 500, color: C.suave }, fechaAR(fecha)),
    ),
    h('div', { fontFamily: 'Manrope', fontWeight: 800, fontSize: historia ? 76 : 62, lineHeight: 1.08, marginTop: historia ? 40 : 30, letterSpacing: -1.5 },
      '¿Dónde rinde más la plata hoy?'),
    h('div', { fontSize: historia ? 34 : 30, color: C.suave, marginTop: 14, lineHeight: 1.35 },
      `En pesos, para plata que necesitás en hasta ${PLAZO_MAX_DIAS} días. Rendimiento mensual (TEM).`),
    // Referencia: inflación
    h('div', {
      alignItems: 'center', justifyContent: 'space-between', marginTop: historia ? 36 : 28, padding: historia ? '26px 32px' : '20px 32px',
      borderRadius: 22, background: C.acentoTinte,
    },
      h('div', { fontSize: 30, fontWeight: 600, color: C.acento }, `Inflación de ${mes(ref.fecha)} (INDEC)`),
      h('div', { fontFamily: 'Manrope', fontWeight: 800, fontSize: 40, color: C.acento }, `${pct(ref.tem, 1)} mensual`),
    ),
    // Ranking
    h('div', { flexDirection: 'column', gap: historia ? 18 : 14, marginTop: historia ? 32 : 24 },
      ...filas.map((o, i) => fila(o, i + 1, altoFila))),
    // Pie
    h('div', { flexGrow: 1 }),
    h('div', { flexDirection: 'column', gap: 8, fontSize: 24, color: C.suave, lineHeight: 1.35 },
      h('div', {}, filas.some(esVariable)
        ? 'Fondos: lo que rindieron el último mes. Los de renta fija varían y pueden bajar.'
        : 'Fondos: lo que rindieron el último mes, no lo que van a rendir.'),
      h('div', {}, `Fuentes: ${fuentes.join(', ')}.`),
      h('div', {}, 'Información educativa. No es una recomendación de inversión.'),
    ),
   ),
  );
}

export async function generarImagen(formato: Formato): Promise<Buffer> {
  const { ancho, alto } = MEDIDAS[formato];
  const svg = await satori(plantilla(formato) as never, { width: ancho, height: alto, fonts: cargarTipografias() });
  return new Resvg(svg, { fitTo: { mode: 'width', value: ancho } }).render().asPng();
}

// Nombres más cortos para que entren en la imagen
function nombreCorto(o: Opcion) {
  if (o.id === 'pf-mejor') return 'Plazo fijo, mejor tasa';
  return o.nombre.replace(/\s+Fondo (Común )?de Dinero\b/i, '').replace(/\s+-\s+Clase\s+/i, ' · Clase ');
}

// Logo de Rinde (public/marca/rinde.svg, generado por scripts/marca/generar_logo.py)
const vb = readFileSync(join(RAIZ, 'public/marca/rinde.svg'), 'utf8').match(/viewBox="[\d.-]+ [\d.-]+ ([\d.]+) ([\d.]+)"/)!;
const PROPORCION_MARCA = Number(vb[1]) / Number(vb[2]);
function logoMarca() {
  return `data:image/svg+xml;base64,${readFileSync(join(RAIZ, 'public/marca/rinde.svg')).toString('base64')}`;
}

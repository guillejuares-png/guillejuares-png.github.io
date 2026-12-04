// Genera el logo de Rinde: "Rind" en Manrope ExtraBold y una "e" dibujada aparte, cuyo trazo sigue de largo y se
// convierte en una flecha que sube. La "e" y la flecha son un solo trazo del mismo grosor: no se superponen.
// Salida: public/marca/rinde.svg, src/data/marca.json (para usarlo en línea), public/favicon.svg y
// public/apple-touch-icon.png.
// Uso: node scripts/marca/logo.mjs [--png carpeta]   (--png además guarda vistas previas)
import opentype from 'opentype.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const RAIZ = process.cwd();
const COLOR = '#0f5e6e';
const buf = readFileSync(join(RAIZ, 'node_modules/@fontsource/manrope/files/manrope-latin-800-normal.woff'));
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const EM = font.unitsPerEm; // 2000

// Todo en unidades de la tipografía, línea de base en y = 0. P() pasa de "y hacia arriba" a SVG (y hacia abajo).
const texto = font.getPath('Rind', 0, 0, EM).toPathData(1);
const xE = font.getAdvanceWidth('Rind', EM); // dónde empieza la "e"
const P = (x, y) => [xE + x, -y];
const f = (p) => p.map((n) => Math.round(n)).join(' ');

// ---------- La "e" ----------
// Mismas medidas que la "e" de Manrope ExtraBold (caja de 80 a 1131 de ancho y de -30 a 1110 de alto),
// pero dibujada como un trazo: así la flecha puede seguirla con el mismo grosor.
const GROSOR = 235; // grosor del trazo, como el de las otras letras
const cx = 605, cy = 540; // centro del ojo de la "e"
const rx = 525 - GROSOR / 2, ry = 570 - GROSOR / 2; // radios del centro del trazo
const RX_ARRIBA = rx * 0.34; // la parte de arriba a la derecha, más angosta: deja lugar para que suba la flecha
const ANG_FIN = -14; // dónde termina la curva de abajo (grados; 0 = derecha, -90 = abajo)
// Centro del trazo de la "e", en ángulos desde la derecha, en sentido antihorario
const punto = (g) => {
  const r = (g * Math.PI) / 180, ancho = g >= -20 && g <= 90 ? RX_ARRIBA : rx; // arriba a la derecha, más angosta
  return [cx + ancho * Math.cos(r), cy + ry * Math.sin(r)];
};
const T = punto(360 + ANG_FIN); // terminación de la "e"
const d = (() => { const r = (ANG_FIN * Math.PI) / 180, v = [-rx * Math.sin(r), ry * Math.cos(r)], l = Math.hypot(...v); return [v[0] / l, v[1] / l]; })();

// ---------- La flecha: sigue la terminación con el mismo grosor y sube por la derecha ----------
const c1 = [T[0] + d[0] * 330, T[1] + d[1] * 330];
const c2 = [1330, 900];
const fin = [1500, 1300];
const dirFin = Math.atan2(fin[1] - c2[1], fin[0] - c2[0]);
const LARGO_PUNTA = 330;
const punta = (a) => [fin[0] - LARGO_PUNTA * Math.cos(dirFin + a), fin[1] - LARGO_PUNTA * Math.sin(dirFin + a)];
const [p1, p2] = [punta(0.72), punta(-0.72)];

// Trazo único: la curva de la "e" (desde la barra, por arriba, la izquierda y abajo) y la flecha
const puntos = [];
for (let g = -12; g <= 360 + ANG_FIN; g += 2) puntos.push(punto(g)); // arranca apenas debajo de la barra
puntos.push(T);
const trazo = `M${puntos.map((p) => f(P(...p))).join(' L')} C${f(P(...c1))} ${f(P(...c2))} ${f(P(...fin))}`;
const flechaPunta = `M${f(P(...p1))} L${f(P(...fin))} L${f(P(...p2))}`;
// Barra del medio: de lado a lado del ojo, un poco más fina (como en Manrope)
const GROSOR_BARRA = 180;
const barra = `M${f(P(cx - rx, cy))} L${f(P(cx + RX_ARRIBA, cy))}`; // los extremos quedan dentro del trazo

const interior = (color) =>
  `<path d="${texto}" fill="${color}"/>` +
  `<path d="${barra}" fill="none" stroke="${color}" stroke-width="${GROSOR_BARRA}"/>` +
  `<path d="${trazo}" fill="none" stroke="${color}" stroke-width="${GROSOR}" stroke-linejoin="round"/>` +
  `<path d="${flechaPunta}" fill="none" stroke="${color}" stroke-width="${GROSOR}" stroke-linecap="round" stroke-linejoin="round"/>`;

// Caja: desde el tope de la flecha hasta la base de la palabra
const margen = 40;
const bb = font.getPath('Rind', 0, 0, EM).getBoundingBox();
const tope = Math.max(fin[1], p1[1], p2[1]) + GROSOR / 2;
const derecha = Math.max(fin[0], p1[0], p2[0]) + GROSOR / 2;
const x0 = bb.x1 - margen, y0 = Math.min(bb.y1, -tope) - margen;
const x1 = xE + derecha + margen, y1 = 30 + margen;
const viewBox = `${Math.round(x0)} ${Math.round(y0)} ${Math.round(x1 - x0)} ${Math.round(y1 - y0)}`;
const svg = (color) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="Rinde">${interior(color)}</svg>`;

mkdirSync(join(RAIZ, 'public/marca'), { recursive: true });
writeFileSync(join(RAIZ, 'public/marca/rinde.svg'), svg(COLOR));
writeFileSync(join(RAIZ, 'src/data/marca.json'), JSON.stringify({ viewBox, interior: interior('currentColor') }, null, 2));

// ---------- Ícono de pestaña: la "e" con la flecha, en blanco sobre un cuadrado petróleo ----------
const ix0 = xE + 80, ix1 = xE + derecha, iy0 = -tope, iy1 = 30; // caja de la "e" con la flecha
const lado = Math.max(ix1 - ix0, iy1 - iy0) * 1.32;
const mx = (ix0 + ix1) / 2, my = (iy0 + iy1) / 2;
const caja = [mx - lado / 2, my - lado / 2].map(Math.round);
const soloE = interior('#fff').replace(/^<path d="[^"]*" fill="#fff"\/>/, ''); // sin "Rind"
const icono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${caja[0]} ${caja[1]} ${Math.round(lado)} ${Math.round(lado)}">` +
  `<rect x="${caja[0]}" y="${caja[1]}" width="${Math.round(lado)}" height="${Math.round(lado)}" rx="${Math.round(lado * 0.22)}" fill="${COLOR}"/>${soloE}</svg>`;
writeFileSync(join(RAIZ, 'public/favicon.svg'), icono);
writeFileSync(join(RAIZ, 'public/apple-touch-icon.png'), new Resvg(icono, { fitTo: { mode: 'width', value: 180 } }).render().asPng());

const i = process.argv.indexOf('--png');
if (i > 0) {
  const dest = process.argv[i + 1];
  for (const [nombre, ancho] of [['grande', 900], ['chico', 120]]) {
    const png = new Resvg(svg(COLOR), { fitTo: { mode: 'width', value: ancho }, background: '#f8f7f4' }).render().asPng();
    writeFileSync(join(dest, `logo-${nombre}.png`), png);
  }
  writeFileSync(join(dest, 'icono.png'), new Resvg(icono, { fitTo: { mode: 'width', value: 180 } }).render().asPng());
}
console.log('Logo generado. viewBox:', viewBox);

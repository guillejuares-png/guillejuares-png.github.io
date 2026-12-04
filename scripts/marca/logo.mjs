// Genera el logo de Rinde: la palabra en Manrope ExtraBold y una flecha que sale de la terminación de la "e".
// Salida: public/marca/rinde.svg (color de marca) y src/data/marca.json (el dibujo, para usarlo en línea).
// Uso: node scripts/marca/logo.mjs [--png carpeta]   (--png además guarda vistas previas)
import opentype from 'opentype.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const RAIZ = process.cwd();
const COLOR = '#0f5e6e';
const buf = readFileSync(join(RAIZ, 'node_modules/@fontsource/manrope/files/manrope-latin-800-normal.woff'));
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

// Todo en unidades de la tipografía (1 em = 2000), línea de base en y = 0, y hacia abajo (como SVG)
const palabra = 'Rinde';
const texto = font.getPath(palabra, 0, 0, font.unitsPerEm).toPathData(1);
const xE = font.getAdvanceWidth('Rind', font.unitsPerEm); // dónde empieza la "e"

// Flecha (coordenadas relativas a la "e"; y hacia arriba = negativo).
// La terminación de la "e" va de (850, 360) a (1122, 282): la flecha nace en su centro y sigue su dirección.
const P = (x, y) => [xE + x, -y];
const ancho = 140; // grosor del trazo
const ini = P(986, 300); // arranca dentro del trazo de la "e", así la unión no se ve
const c1 = P(1300, 330);
const c2 = P(1440, 620);
const fin = P(1570, 1250);
// Punta: dos trazos cortos hacia atrás, a ±40° de la dirección final
const dir = Math.atan2(fin[1] - c2[1], fin[0] - c2[0]);
const largoPunta = 300;
const punta = (ang) => [fin[0] - largoPunta * Math.cos(dir + ang), fin[1] - largoPunta * Math.sin(dir + ang)];
const [p1, p2] = [punta(0.75), punta(-0.75)];
const f = (p) => p.map((n) => Math.round(n)).join(' ');
const flecha = `M${f(ini)} C${f(c1)} ${f(c2)} ${f(fin)} M${f(p1)} L${f(fin)} L${f(p2)}`;

// Unión: la terminación de la "e" está cortada en diagonal y es más ancha que la flecha. Un relleno va de ese corte
// al trazo de la flecha, para que se vea como un solo trazo que se afina.
const bez = (t) => [0, 1].map((k) => (1 - t) ** 3 * ini[k] + 3 * (1 - t) ** 2 * t * c1[k] + 3 * (1 - t) * t ** 2 * c2[k] + t ** 3 * fin[k]);
const tUnion = 0.16;
const A = bez(tUnion), B = bez(tUnion + 0.01);
const largo = Math.hypot(B[0] - A[0], B[1] - A[1]);
const n = [-(B[1] - A[1]) / largo, (B[0] - A[0]) / largo]; // normal
const arribaA = [A[0] - n[0] * ancho / 2, A[1] - n[1] * ancho / 2];
const abajoA = [A[0] + n[0] * ancho / 2, A[1] + n[1] * ancho / 2];
// esquinas del corte, apenas metidas dentro de la "e" para que no quede una línea entre las dos piezas
const [corteArriba, corteAbajo] = [P(838, 342), P(1100, 266)];
// borde de arriba: curva suave desde la esquina superior del corte hasta el trazo
const ctrl = P(990, 375);
const union = `M${f(corteArriba)} L${f(P(852, 362))} Q${f(ctrl)} ${f(arribaA)} L${f(abajoA)} L${f(corteAbajo)} L${f(P(960, 250))} Z`;

// Caja: desde el tope de la flecha hasta la base de la palabra
const margen = 40;
const bb = font.getPath(palabra, 0, 0, font.unitsPerEm).getBoundingBox();
const x0 = bb.x1 - margen, y0 = Math.min(bb.y1, fin[1], p1[1], p2[1]) - ancho / 2 - margen;
const x1 = Math.max(bb.x2, fin[0], p1[0], p2[0]) + ancho / 2 + margen, y1 = bb.y2 + margen;
const viewBox = `${Math.round(x0)} ${Math.round(y0)} ${Math.round(x1 - x0)} ${Math.round(y1 - y0)}`;

const cuerpo = (color) =>
  `<path d="${texto}" fill="${color}"/><path d="${union}" fill="${color}"/>` +
  `<path d="${flecha}" fill="none" stroke="${color}" stroke-width="${ancho}" stroke-linecap="round" stroke-linejoin="round"/>`;
const svg = (color) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="Rinde">${cuerpo(color)}</svg>`;

mkdirSync(join(RAIZ, 'public/marca'), { recursive: true });
writeFileSync(join(RAIZ, 'public/marca/rinde.svg'), svg(COLOR));
writeFileSync(join(RAIZ, 'src/data/marca.json'), JSON.stringify({ viewBox, texto, union, flecha, ancho }, null, 2));

// Ícono de pestaña (favicon): la "e" con la flecha, en blanco sobre un cuadrado petróleo
const letraE = font.getPath('e', xE, 0, font.unitsPerEm).toPathData(1);
const eBox = font.getPath('e', xE, 0, font.unitsPerEm).getBoundingBox();
const ix0 = eBox.x1, ix1 = Math.max(fin[0], p1[0], p2[0]) + ancho / 2;
const iy0 = Math.min(fin[1], p1[1], p2[1]) - ancho / 2, iy1 = eBox.y2;
const lado = Math.max(ix1 - ix0, iy1 - iy0) * 1.36; // aire alrededor
const cx = (ix0 + ix1) / 2, cy = (iy0 + iy1) / 2;
const icono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${Math.round(cx - lado / 2)} ${Math.round(cy - lado / 2)} ${Math.round(lado)} ${Math.round(lado)}">` +
  `<rect x="${Math.round(cx - lado / 2)}" y="${Math.round(cy - lado / 2)}" width="${Math.round(lado)}" height="${Math.round(lado)}" rx="${Math.round(lado * 0.22)}" fill="${COLOR}"/>` +
  `<path d="${letraE}" fill="#fff"/><path d="${union}" fill="#fff"/>` +
  `<path d="${flecha}" fill="none" stroke="#fff" stroke-width="${Math.round(ancho * 1.25)}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
writeFileSync(join(RAIZ, 'public/favicon.svg'), icono);
writeFileSync(join(RAIZ, 'public/apple-touch-icon.png'), new Resvg(icono, { fitTo: { mode: 'width', value: 180 } }).render().asPng());

const i = process.argv.indexOf('--png');
if (i > 0) {
  const dest = process.argv[i + 1];
  for (const [nombre, ancho] of [['grande', 900], ['chico', 120]]) {
    const png = new Resvg(svg(COLOR), { fitTo: { mode: 'width', value: ancho }, background: '#f8f7f4' }).render().asPng();
    writeFileSync(join(dest, `logo-${nombre}.png`), png);
  }
}
console.log('Logo generado. viewBox:', viewBox);

// Composición de la cartera de los fondos money market (CAFCI, ficha regulatoria, dato de fin de mes).
// Se carga a mano una vez por mes en datos/carteras.json: ver datos/COMO-CARGAR-CARTERAS.md.
import carterasJson from '../../datos/carteras.json';

// Cada tipo de activo tiene siempre el mismo color, en todos los fondos (el color sigue al activo, no al puesto).
// Colores validados para daltonismo (paleta categórica de referencia, sin rojo: la guía de estilo no usa rojo
// en datos financieros). Como algunos tienen poco contraste con el blanco, siempre van con su nombre y su % al lado.
export const TIPOS = [
  { id: 'plazo-fijo', nombre: 'Plazos fijos', color: '#257de0', def: 'Depósitos a plazo en bancos.' },
  { id: 'cuenta', nombre: 'Cuentas a la vista', color: '#f47230', def: 'Plata en cuentas corrientes o remuneradas de bancos, disponible en el momento.' },
  { id: 'cauciones', nombre: 'Cauciones', color: '#00b894', def: 'Préstamos de muy corto plazo en la bolsa, con títulos como garantía.' },
  { id: 'pases', nombre: 'Pases', color: '#f2a600', def: 'Préstamos de muy corto plazo entre entidades, con títulos como garantía.' },
  { id: 'titulos', nombre: 'Títulos públicos', color: '#ee7fac', def: 'Letras y bonos del Estado.' },
  { id: 'empresas', nombre: 'Deuda de empresas', color: '#008a17', def: 'Obligaciones negociables y bonos de empresas.' },
  { id: 'otros', nombre: 'Otros', color: '#8c8a93', def: 'Otros activos que CAFCI no detalla.' },
] as const;
type Tipo = (typeof TIPOS)[number];

// Nombre en la ficha de CAFCI → tipo
const EQUIVALENCIAS: Record<string, Tipo['id']> = {
  'plazo fijo': 'plazo-fijo',
  'cuenta corriente': 'cuenta',
  'cauciones': 'cauciones',
  'pases': 'pases',
  'titulos publicos': 'titulos',
  'obligaciones negociables': 'empresas',
  'obligaciones negociables convertibles': 'empresas',
  'bonos corporativos': 'empresas',
};
const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export type Parte = Tipo & { pct: number; incluye: string[] };
export type Cartera = { fecha: string; idCafci: number; partes: Parte[]; fuente: string; url: string };

const porFondo = new Map(carterasJson.fondos.map((f) => [f.fondo, f]));

/** Composición agrupada por tipo de activo, de mayor a menor. null si no hay dato para ese fondo. */
export function carteraDe(fondo: string): Cartera | null {
  const f = porFondo.get(fondo);
  if (!f) return null;
  const suma = new Map<Tipo['id'], { pct: number; incluye: string[] }>();
  for (const [nombre, pct] of Object.entries(f.composicion as Record<string, number>)) {
    const id = EQUIVALENCIAS[normalizar(nombre)] ?? 'otros';
    const s = suma.get(id) ?? { pct: 0, incluye: [] };
    s.pct += pct;
    s.incluye.push(nombre);
    suma.set(id, s);
  }
  const partes = TIPOS.filter((t) => suma.has(t.id))
    .map((t) => ({ ...t, ...suma.get(t.id)! }))
    .sort((a, b) => (a.id === 'otros' ? 1 : b.id === 'otros' ? -1 : b.pct - a.pct)); // "Otros" siempre al final
  return { fecha: carterasJson.fecha, idCafci: f.id_cafci, partes, fuente: carterasJson.fuente, url: carterasJson.url_fuente };
}

export const fechaCarteras = carterasJson.fecha;

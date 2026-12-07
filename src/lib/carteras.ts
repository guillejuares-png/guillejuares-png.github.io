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
  { id: 'titulos', nombre: 'Títulos públicos', color: '#ee7fac', def: 'Letras y bonos de un Estado.' },
  { id: 'empresas', nombre: 'Deuda de empresas', color: '#008a17', def: 'Obligaciones negociables, cheques y pagarés de empresas.' },
  { id: 'fondos', nombre: 'Otros fondos', color: '#6a4ce2', def: 'Cuotapartes de otros fondos comunes de inversión.' },
  { id: 'otros', nombre: 'Otros', color: '#8c8a93', def: 'Otros activos que la ficha no detalla.' },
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
  // Fichas técnicas de las gestoras (fondos que no están en el comparador de CAFCI)
  'plazos fijos': 'plazo-fijo', 'plazos fijos en pesos': 'plazo-fijo', 'plazos fijos usb': 'plazo-fijo',
  'cuentas remuneradas en pesos': 'cuenta', 'cuentas remuneradas en dolares mep': 'cuenta',
  'caja y equivalentes': 'cuenta', 'disponibilidades': 'cuenta',
  'caucion': 'cauciones', 'pases y cauciones': 'cauciones',
  'titulos publicos - cer': 'titulos', 'soberano': 'titulos', 'tesoro ee.uu.': 'titulos',
  'bonos soberano ars fija': 'titulos', 'letras soberano en pesos ars fija': 'titulos',
  'bonos soberano dual (fija/tamar) fija': 'titulos', 'bonos soberano ars tamar': 'titulos',
  'cheques de pago diferido': 'empresas', 'cheques de pago diferido - no garantizados': 'empresas',
  'pagare bursatil': 'empresas', 'corporativos': 'empresas', 'bonos corporativo usb fija': 'empresas',
  'bonos corporativo usd': 'empresas', 'obligaciones negociables corporativas argentinas': 'empresas',
  'fci money market': 'fondos', 'money market': 'fondos', 'fondos comunes de inversion': 'fondos',
};
const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export type Parte = Tipo & { pct: number; incluye: string[] };
export type Tenencia = { original: string; nombre: string; detalle: string; tipo: Tipo; pct: number; resto: boolean };
export type Cartera = { fecha: string; partes: Parte[]; tenencias: Tenencia[]; fuente: string; url: string; nota: string | null };

// Cada fondo puede traer su propia fuente (ficha técnica de la gestora); si no, es la ficha regulatoria de CAFCI.
type FondoCarga = {
  fondo: string; id_cafci?: number | null; composicion: Record<string, number>; tenencias?: Record<string, number>;
  fecha?: string; fuente?: string; url_fuente?: string; nota?: string;
};

// --- Principales tenencias ---
// CAFCI las publica con nombres abreviados ("Pzo Fi U$S Bco Nacion"). Se pasan a un nombre legible con reglas fijas;
// el nombre original de CAFCI aparece al pasar el mouse. Lo que no encaja en ninguna regla se muestra tal cual.

// Abreviaturas de bancos → nombre completo. Lo que no está acá se muestra como viene, con "Banco" adelante.
const BANCOS: Record<string, string> = {
  'nacion': 'Nación', 'cordoba': 'de Córdoba', 'santander ri': 'Santander', 'comaf': 'Comafi', 'de valo': 'de Valores',
  'serv tr': 'de Servicios y Transacciones', 'de serv y transacciones (bst)': 'de Servicios y Transacciones',
  'indus': 'Industrial', 'chaco': 'del Chaco',
};
const SIN_BANCO = new Set(['wilobank']); // marcas que ya son el nombre
const MERCADOS = ['BYMA', 'Merval', 'MAE', 'MAV'];
const tipoPorId = (id: Tipo['id']) => TIPOS.find((t) => t.id === id)!;

function entidad(texto: string): string {
  let r = texto.replace(/^\.\s*/, '').trim();
  if (/^N\s+Banco de Santa Fe$/i.test(r)) return 'Nuevo Banco de Santa Fe';
  const nuevo = /^Nvo\s+/i.test(r);
  r = r.replace(/^Nvo\s+/i, '').replace(/^(Bco|Banco)\s+/i, '');
  if (SIN_BANCO.has(r.toLowerCase())) return r;
  return `${nuevo ? 'Nuevo ' : ''}Banco ${BANCOS[r.toLowerCase()] ?? r}`;
}

function leerTenencia(original: string, pct: number): Tenencia {
  const base = { original, pct, resto: false };
  if (original === 'Otros') {
    return { ...base, nombre: 'Resto de la cartera', detalle: 'Las demás tenencias juntas', tipo: tipoPorId('otros'), resto: true };
  }
  const m = original.match(/^(Pzo Fi|Cta Cte|Caucion Colocadora|Pase Colocador)\s+(\$|ARS|U\$S|U\$|USD)\s+(Rem\s+)?(.*)$/i);
  if (m) {
    const [, clase, mon, rem, resto] = m;
    const moneda = mon === '$' || mon === 'ARS' ? 'en pesos' : 'en dólares';
    const k = clase.toLowerCase();
    if (k.startsWith('pzo')) return { ...base, nombre: entidad(resto), detalle: `Plazo fijo ${moneda}`, tipo: tipoPorId('plazo-fijo') };
    if (k.startsWith('cta')) return { ...base, nombre: entidad(resto), detalle: `${rem ? 'Cuenta remunerada' : 'Cuenta corriente'} ${moneda}`, tipo: tipoPorId('cuenta') };
    const mercado = MERCADOS.find((x) => x.toLowerCase() === resto.trim().toLowerCase()) ?? resto.trim();
    if (k.startsWith('caucion')) return { ...base, nombre: `Caución en ${mercado}`, detalle: `Caución ${moneda}`, tipo: tipoPorId('cauciones') };
    return { ...base, nombre: `Pase en ${mercado}`, detalle: `Pase ${moneda}`, tipo: tipoPorId('pases') };
  }
  if (/^(Lecap|Bono|Letra|Boncap|Bonte)\b/i.test(original)) return { ...base, nombre: original, detalle: 'Título público', tipo: tipoPorId('titulos') };
  if (/^Pagar[eé] Burs[aá]til/i.test(original)) return { ...base, nombre: 'Pagaré bursátil', detalle: 'Deuda de empresas, a más de 90 días', tipo: tipoPorId('empresas') };
  return { ...base, nombre: original, detalle: 'Otro activo', tipo: tipoPorId('otros') };
}

const porFondo = new Map((carterasJson.fondos as FondoCarga[]).map((f) => [f.fondo, f]));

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
  // "Otros activos netos" puede venir negativo (operaciones pendientes): no se puede dibujar, se saca y se aclara en la nota
  for (const [id, s] of suma) if (s.pct <= 0) suma.delete(id);
  const partes = TIPOS.filter((t) => suma.has(t.id))
    .map((t) => ({ ...t, ...suma.get(t.id)! }))
    .sort((a, b) => (a.id === 'otros' ? 1 : b.id === 'otros' ? -1 : b.pct - a.pct)); // "Otros" siempre al final
  const tenencias = Object.entries((f as { tenencias?: Record<string, number> }).tenencias ?? {})
    .map(([nombre, pct]) => leerTenencia(nombre, pct))
    .sort((a, b) => (a.resto ? 1 : b.resto ? -1 : b.pct - a.pct)); // "Otros" siempre al final
  return {
    fecha: f.fecha ?? carterasJson.fecha, partes, tenencias,
    fuente: f.fuente ?? 'CAFCI, ficha regulatoria',
    url: f.url_fuente ?? (f.id_cafci ? `https://estadisticas.cafci.org.ar/v2/fondos/${f.id_cafci}/ficha-regulatoria` : carterasJson.url_fuente),
    nota: f.nota ?? null,
  };
}

export const fechaCarteras = carterasJson.fecha;

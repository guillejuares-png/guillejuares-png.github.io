// Logos oficiales de bancos, billeteras y gestoras. Solo el ISOTIPO (el símbolo, sin el nombre escrito):
// el nombre ya aparece al lado, y achicado un logo con texto no se lee.
// Fuentes:
//  - Bancos (public/logos/bancos-iso/<código BCRA>.*), en este orden de preferencia:
//    1. el logo vectorial (SVG) o el ícono grande del sitio oficial del banco;
//    2. el ícono de la app oficial del banco en Google Play (512 px), cuando el sitio solo tiene uno chico
//       (Credicoop, Dino, Formosa);
//    3. el símbolo recortado del logo que publica el BCRA en su comparador.
//    Originales y descargas intermedias: datos/logos-originales/.
//    (public/logos/bancos/ guarda los logos completos del BCRA, con el nombre; hoy no se muestran.)
//  - Gestoras y billeteras: ícono oficial publicado en el sitio de cada empresa (public/logos/empresas/)
//  - Ualá: imagen enviada por la autora
//  - Naranja X y Prex: ícono de su app oficial en Google Play (512 px), porque en sus sitios el logo es solo
//    el nombre escrito. Naranja X recortado al símbolo «NX». Originales: datos/logos-originales/billeteras/
// Las gestoras que pertenecen a un banco usan el símbolo de su banco.
// Si una empresa no tiene logo cargado, el sitio muestra sus iniciales.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const PUBLIC = join(process.cwd(), 'public');
const existe = (ruta: string) => existsSync(join(PUBLIC, ruta));

/** Isotipo de un banco por su código BCRA (ej. 11 = Banco Nación), si está descargado. */
export function logoBanco(codigo: number): string | null {
  const base = `logos/bancos-iso/${String(codigo).padStart(5, '0')}`;
  for (const ext of ['svg', 'png', 'webp', 'jpg']) if (existe(`${base}.${ext}`)) return `/${base}.${ext}`;
  return null;
}

const EMPRESAS: Record<string, string> = {
  'mercado-pago': 'logos/empresas/mercado-pago.svg',
  uala: 'logos/empresas/uala.png',
  delta: 'logos/empresas/delta.png',
  megaqm: 'logos/empresas/megaqm.png',
  'vinci-compass': 'logos/empresas/vinci-compass.png',
  balanz: 'logos/empresas/balanz.png',
  allaria: 'logos/empresas/allaria.svg',
  cocos: 'logos/empresas/cocos.png',
  'personal-pay': 'logos/empresas/personal-pay.svg',
  'naranja-x': 'logos/empresas/naranja-x.png',
  prex: 'logos/empresas/prex.png',
  'bull-market': 'logos/empresas/bull-market.png',
  consultatio: 'logos/empresas/consultatio.png',
  parakeet: 'logos/empresas/parakeet.png',
  novus: 'logos/empresas/novus.png',
  'cono-sur': 'logos/empresas/cono-sur.png',
  sbs: 'logos/empresas/sbs.png',
  bavsa: 'logos/empresas/bavsa.svg',
  puente: 'logos/empresas/puente.png',
  zofingen: 'logos/empresas/zofingen.svg',
  blacktoro: 'logos/empresas/blacktoro.png',
  schroders: 'logos/empresas/schroders.png',
  stonex: 'logos/empresas/stonex.webp',
  'max-capital': 'logos/empresas/max-capital.svg',
};
const empresa = (id: string) => (EMPRESAS[id] && existe(EMPRESAS[id]) ? `/${EMPRESAS[id]}` : null);

// Gestoras (nombre corto, como aparece en el sitio) → banco dueño (código BCRA) o empresa
const GESTORA_A_BANCO: Record<string, number> = {
  'Santander Asset Management': 72,
  'Galicia Asset Management': 7,
  'BBVA Asset Management Argentina': 17,
  'Macro Fondos': 285,
  'ICBC Investments Argentina': 15,
  'Supervielle Asset Management': 27,
  'Patagonia Inversora': 34,
  'Provinfondos': 14, // Banco Provincia
  'Pellegrini': 11, // Banco Nación
  'Ciudad Administradora de Activos': 29,
  'Comafi Administradora de Inversiones': 299,
  'Mariva Asset Management': 254,
  'Bancor Fondos': 20, // Banco de la Provincia de Córdoba
  'Nuevo Chaco Fondos': 311,
  'Industrial Asset Management': 322, // Banco Industrial
  'Proahorro Administradora de Activos': 191, // Banco Credicoop
  'CMF Asset Management': 319,
};
const GESTORA_A_EMPRESA: Record<string, string> = {
  'Mercado Pago Asset Managemet': 'mercado-pago', // así lo escribe CAFCI
  'Mercado Pago Asset Management': 'mercado-pago',
  'Ualá Fondos': 'uala',
  'Delta Asset Management': 'delta',
  'MEGA QM': 'megaqm',
  'Investis Asset Management': 'vinci-compass', // hoy Vinci Compass Argentina
  'Balanz': 'balanz',
  'Allaria Fondos Administrados': 'allaria',
  'Cocos Asset Management': 'cocos',
  'Bull Market Asset Management': 'bull-market',
  'Consultatio Asset Management': 'consultatio',
  'Parakeet': 'parakeet',
  'Novus Asset Management': 'novus',
  'Cono Sur': 'cono-sur',
  'SBS Asset Management': 'sbs',
  'BAVSA Fondos': 'bavsa',
  'Puente Asset Management': 'puente',
  'Zofingen Investment': 'zofingen',
  // Chimpay: su ícono oficial es el nombre escrito, sin símbolo aparte → se muestran sus iniciales
  'Blacktoro Asset Management': 'blacktoro',
  'Schroder': 'schroders',
  'StoneX Asset Management': 'stonex',
  'Max Capital Asset Management': 'max-capital',
};

export function logoGestora(gestora: string): string | null {
  if (GESTORA_A_BANCO[gestora]) return logoBanco(GESTORA_A_BANCO[gestora]);
  if (GESTORA_A_EMPRESA[gestora]) return empresa(GESTORA_A_EMPRESA[gestora]);
  return null;
}

/** Billeteras: por el id de datos/billeteras.json */
export function logoBilletera(id: string): string | null {
  return empresa(id);
}

/** Tabla gestora → logo, para las páginas que arman listas en el navegador. */
export function mapaLogosGestoras(gestoras: string[]): Record<string, string> {
  return Object.fromEntries(gestoras.map((g) => [g, logoGestora(g)]).filter(([, l]) => l)) as Record<string, string>;
}

/** Iniciales para cuando no hay logo: "Adcap Asset Management" → "AA" */
export function iniciales(nombre: string): string {
  const palabras = nombre
    .replace(/\b(S\.?A\.?U?|S\.G\.F\.C\.I|Asset Management|Fondos|Administradora de|Inversiones)\b\.?/gi, ' ')
    .split(/\s+/)
    .filter((p) => p && /[A-Za-zÁÉÍÓÚÑ0-9]/.test(p) && !/^(de|del|la|y|el)$/i.test(p));
  const base = palabras.length ? palabras : nombre.split(/\s+/);
  // Una sola palabra ("Adcap") → sus dos primeras letras ("AD")
  return (base.length === 1 ? base[0].slice(0, 2) : base.slice(0, 2).map((p) => p[0]).join('')).toUpperCase();
}

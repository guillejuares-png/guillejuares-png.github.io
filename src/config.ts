// Configuración general del sitio.
// El nombre es PROVISORIO (decisión abierta #1): cambialo acá y se actualiza en todo el sitio.
export const SITIO = {
  // false = el sitio está online pero oculto a los buscadores (Google, etc.). Cambiar a true para hacerlo público.
  indexable: false,
  nombre: 'Rinde',
  bajada: 'Corto y mediano plazo en pesos y dólares, con datos oficiales',
  avisoLegal:
    'Información general con fines educativos. No constituye recomendación ni asesoramiento de inversión. Rendimientos pasados no garantizan resultados futuros.',
};

export type Seccion = {
  slug: string; // '' = inicio
  titulo: string;
  grupo?: string; // título bajo el que va en el menú lateral; sin grupo, va suelta
  descripcion: string;
  etapa: 1 | 2 | 3;
  icono: string; // nombre del ícono en Icono.astro
};

// Orden del menú lateral (escritorio). Spec §4.2
export const SECCIONES: Seccion[] = [
  { slug: '', titulo: 'Hoy', descripcion: 'Ranking unificado de todas las opciones, indicadores del día y qué cambió.', etapa: 1, icono: 'hoy' },
  { slug: 'fondos', grupo: 'Dónde invertir', titulo: 'Fondos', descripcion: 'Ranking por categoría, comparador, ficha de cada fondo y flujos.', etapa: 1, icono: 'fondos' },
  { slug: 'billeteras', grupo: 'Dónde invertir', titulo: 'Billeteras', descripcion: 'Tasa, tope, condiciones y el fondo que hay detrás de cada billetera.', etapa: 1, icono: 'billetera' },
  { slug: 'plazo-fijo', grupo: 'Dónde invertir', titulo: 'Plazo fijo', descripcion: 'Tasas banco por banco, plazo fijo UVA y promedio en dólares.', etapa: 1, icono: 'banco' },
  { slug: 'cauciones', grupo: 'Dónde invertir', titulo: 'Cauciones', descripcion: 'Tasas por plazo (1, 7, 14 y 30 días) y tasa neta estimada.', etapa: 2, icono: 'caucion' },
  { slug: 'letras', grupo: 'Dónde invertir', titulo: 'Letras y bonos', descripcion: 'Curvas de tasa fija (LECAP/BONCAP), CER, dólar linked y TAMAR.', etapa: 2, icono: 'curva' },
  { slug: 'mercado', grupo: 'Contexto', titulo: 'Mercado', descripcion: 'Dólar oficial, reservas, depósitos en dólares, tasas, elecciones y flujos de los fondos.', etapa: 2, icono: 'mercado' },
  { slug: 'research', grupo: 'Contexto', titulo: 'Research', descripcion: 'Noticias de actualidad: lo que se movió, lo que publicaron los organismos, lo que cuentan los medios y la agenda económica.', etapa: 2, icono: 'research' },
  { slug: 'perfil', grupo: 'Herramientas', titulo: 'Según tu perfil', descripcion: 'Test breve y qué tipos de instrumentos suele usar cada perfil. Educativo, no recomendaciones.', etapa: 2, icono: 'perfil' },
  { slug: 'calculadoras', grupo: 'Herramientas', titulo: 'Calculadoras', descripcion: 'TNA a TEM y TEA, si le gana a la inflación, interés compuesto y tasa neta.', etapa: 1, icono: 'calculadora' },
  { slug: 'aprende', grupo: 'Herramientas', titulo: 'Aprendé', descripcion: 'Guía por plazo, glosario, cómo leer cada dato y preguntas frecuentes.', etapa: 1, icono: 'aprende' },
  { slug: 'sobre-mi', titulo: 'Sobre mí', descripcion: 'Quién está detrás, newsletter, redes, aviso legal, metodología y fuentes.', etapa: 1, icono: 'persona' },
];

// Barra inferior en el celular (5 accesos). "Más" abre el resto.
export const NAV_CELULAR = [
  { href: '/', titulo: 'Hoy', icono: 'hoy', activo: [''] },
  { href: '/fondos', titulo: 'Fondos', icono: 'fondos', activo: ['fondos'] },
  { href: '/tasas', titulo: 'Tasas', icono: 'banco', activo: ['tasas', 'billeteras', 'plazo-fijo', 'cauciones', 'letras'] },
  { href: '/perfil', titulo: 'Tu perfil', icono: 'perfil', activo: ['perfil'] },
];

export const PLAZOS = [
  { id: 'dia', titulo: 'En el día', corto: 'En el día', dias: 0 },
  { id: '7', titulo: 'Hasta 7 días', corto: '7 días', dias: 7 },
  { id: '30', titulo: 'Hasta 30 días', corto: '30 días', dias: 30 },
  { id: 'mas', titulo: 'Más de 30 días', corto: '+30 días', dias: Number.POSITIVE_INFINITY },
] as const;

export const PLAZO_POR_DEFECTO = '30';

// Formato argentino: coma decimal, punto de miles.

const cache = new Map<string, Intl.NumberFormat>();
function nf(min: number, max: number): Intl.NumberFormat {
  const k = `${min}-${max}`;
  if (!cache.has(k)) {
    cache.set(k, new Intl.NumberFormat('es-AR', { minimumFractionDigits: min, maximumFractionDigits: max }));
  }
  return cache.get(k)!;
}

/** 0.0246 → "2,46%" */
export function pct(x: number, decimales = 2): string {
  return `${nf(decimales, decimales).format(x * 100)}%`;
}

/** Diferencia en puntos porcentuales: 0.0012 → "+0,12 p.p." */
export function pp(x: number, decimales = 2): string {
  const signo = x > 0 ? '+' : x < 0 ? '−' : '';
  return `${signo}${nf(decimales, decimales).format(Math.abs(x) * 100)} p.p.`;
}

/** 1625 → "$1.625" */
export function pesos(x: number, decimales = 0): string {
  return `$${nf(decimales, decimales).format(x)}`;
}

export function numero(x: number, decimales = 0): string {
  return nf(decimales, decimales).format(x);
}

/** "2026-11-27" → "27/11/2026" */
export function fecha(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

const zonaAR = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});

/** Cualquier fecha-hora ISO (con zona o en UTC) → "30/11/2026 21:05", en hora argentina */
export function fechaHora(iso: string): string {
  const p = Object.fromEntries(zonaAR.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/** Cualquier fecha-hora ISO → "30/11/2026", en hora argentina */
export function fechaAR(iso: string): string {
  return fechaHora(iso).slice(0, 10);
}

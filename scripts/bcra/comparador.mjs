// Tasas de plazo fijo por banco (comparador del BCRA). El BCRA no guarda historial de esta tabla:
// si un día no se baja, se pierde. Por eso se guarda una copia por día en datos/bcra/plazos-fijos/, antes que el resto.
// Uso: node scripts/bcra/comparador.mjs (también lo usa actualizar.mjs)
import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CARPETA_PF = join(RAIZ, 'datos', 'bcra', 'plazos-fijos');
const COMPARADOR = 'https://www.bcra.gob.ar/api/endpoints/plazos-fijos.php';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; web-corto-plazo)', Accept: 'application/json' };

/** Baja la tabla, la valida y guarda la copia del día */
export async function guardarComparador() {
  const hoyIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
  const r = await fetch(COMPARADOR, { headers: HEADERS });
  if (!r.ok) throw new Error(`${COMPARADOR} respondió ${r.status}`);
  const pf = await r.json();
  if (!pf.success || !Array.isArray(pf.top10)) throw new Error('El comparador de plazos fijos cambió de formato.');
  const limpiar = (b, grupo) => ({
    codigo: b.codigo,
    entidad: String(b.entidad).trim(),
    grupo, // 'top10' = 10 bancos con más depósitos; 'otros' = informan tasa para no clientes
    tna_clientes: b.tasa_con_relacion > 0 ? b.tasa_con_relacion / 100 : null,
    tna_no_clientes: b.tasa_sin_relacion > 0 ? b.tasa_sin_relacion / 100 : null,
    web: b.web || null,
  });
  const bancos = [...pf.top10.map((b) => limpiar(b, 'top10')), ...(pf.otros ?? []).map((b) => limpiar(b, 'otros'))];
  if (bancos.length < 10) throw new Error(`El comparador trajo solo ${bancos.length} bancos.`);
  const fuera = bancos.filter((b) => [b.tna_clientes, b.tna_no_clientes].some((t) => t !== null && (t < 0.01 || t > 2)));
  if (fuera.length) throw new Error(`Tasas fuera de rango en el comparador: ${fuera.map((b) => b.entidad).join(', ')}`);
  await mkdir(CARPETA_PF, { recursive: true });
  await writeFile(join(CARPETA_PF, `${hoyIso}.json`), JSON.stringify({ consultado: hoyIso, bancos }, null, 1));
  return bancos;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) console.log(`Comparador del BCRA: ${(await guardarComparador()).length} bancos guardados.`);

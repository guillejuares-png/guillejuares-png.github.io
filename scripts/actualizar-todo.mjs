// Actualiza todas las fuentes. Si una falla, las demás siguen igual; al final se prueba de nuevo con las que fallaron
// y, si no hubo caso, conservan su último dato y se sale con error para que quede marcado.
// Uso: npm run datos

import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PASOS = [
  ['CAFCI: descarga', 'scripts/cafci/descargar.mjs'],
  ['CAFCI: proceso', 'scripts/cafci/procesar.mjs'],
  ['BCRA e INDEC', 'scripts/bcra/actualizar.mjs'],
  ['BCRA: plazo fijo UVA', 'scripts/bcra/uva.mjs'],
  ['BCRA: historia para Mercado', 'scripts/bcra/historia.mjs'],
  ['CAFCI: flujos agregados', 'scripts/cafci/flujos.mjs'],
  ['Contexto: Fed, elecciones, dólar MEP', 'scripts/contexto/historico.mjs'],
  ['REM vs. datos oficiales', 'scripts/contexto/rem.mjs'],
  ['Licitaciones del Tesoro', 'scripts/finanzas/licitaciones.mjs'],
  ['Research: titulares de medios y organismos', 'scripts/research/titulares.mjs'],
  ['Billeteras (carga manual)', 'scripts/billeteras/validar.mjs'],
];

// Si falla la descarga de CAFCI, el proceso igual corre sobre la última planilla guardada.
const RED = pathToFileURL(join(RAIZ, 'scripts', 'red.mjs')).href; // reintentos de descarga
const correr = ([nombre, script]) => {
  console.log(`\n== ${nombre}`);
  return spawnSync(process.execPath, ['--import', RED, join(RAIZ, script)], { cwd: RAIZ, stdio: 'inherit', timeout: 300_000 }).status === 0;
};
let pendientes = PASOS.filter((p) => !correr(p));
if (pendientes.length) {
  // Desde la primera que falló, por si las siguientes usan su dato
  console.log(`\nSegunda vuelta por: ${pendientes.map((p) => p[0]).join(', ')}`);
  await new Promise((r) => setTimeout(r, Number(process.env.ESPERA_VUELTA ?? 60) * 1000));
  pendientes = PASOS.slice(PASOS.indexOf(pendientes[0])).filter((p) => !correr(p));
}
const fallas = pendientes.map((p) => p[0]);
if (!correr(['Fechas de cada fuente', 'scripts/fechas.mjs'])) fallas.push('control de fechas');

if (fallas.length) {
  console.error(`\nFallaron: ${fallas.join(', ')}. El resto se actualizó; esas conservan su último dato.`);
  process.exit(1);
}
console.log('\nTodo actualizado.');

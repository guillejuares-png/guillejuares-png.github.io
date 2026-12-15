// Actualiza todas las fuentes. Si una falla, las demás siguen igual,
// y al final sale con error para que quede marcado en el registro.
// Uso: npm run datos

import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const fallas = [];
for (const [nombre, script] of PASOS) {
  console.log(`\n== ${nombre}`);
  const r = spawnSync(process.execPath, [join(RAIZ, script)], { cwd: RAIZ, stdio: 'inherit' });
  if (r.status !== 0) fallas.push(nombre);
}

if (fallas.length) {
  console.error(`\nFallaron: ${fallas.join(', ')}. El resto se actualizó.`);
  process.exit(1);
}
console.log('\nTodo actualizado.');

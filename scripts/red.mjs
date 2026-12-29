// Reintentos para todas las descargas. actualizar-todo.mjs lo carga antes de cada script (node --import), así que no hay que tocarlos.
// Reintenta si no hubo respuesta, si tardó más de 45 segundos o si el sitio dio un error pasajero (408, 429 o 5xx).
// Un 403 o un 404 no se reintentan: el sitio respondió que no.
const original = globalThis.fetch;
const ESPERAS = (process.env.ESPERAS_RED ?? '5,20').split(',').map((s) => Number(s) * 1000);
const LIMITE = 45_000;
const pasajero = (n) => n === 408 || n === 429 || n >= 500;
globalThis.fetch = async (url, opciones = {}) => {
  for (let i = 0; ; i++) {
    let motivo;
    try {
      const r = await original(url, { ...opciones, signal: AbortSignal.timeout(LIMITE) }); // cada intento con su propio límite de tiempo
      if (!pasajero(r.status) || i >= ESPERAS.length) return r;
      motivo = `respondió ${r.status}`;
      await r.body?.cancel();
    } catch (e) {
      if (i >= ESPERAS.length) throw e;
      motivo = e.cause?.code ?? e.name;
    }
    console.warn(`  Reintento ${i + 1}: ${new URL(url).host} ${motivo}`);
    await new Promise((r) => setTimeout(r, ESPERAS[i]));
  }
};

# Web de inversiones de corto y mediano plazo

Sitio en [Astro](https://astro.build). Especificación: `../especificacion-web-corto-plazo.md`.

## Comandos

```powershell
npm install      # la primera vez
npm run dev      # sitio de prueba en http://localhost:4321
npm run build    # genera dist/ para publicar
npm run datos    # actualiza todas las fuentes: CAFCI, BCRA e INDEC
```

## Billeteras (carga manual semanal)

Instrucciones paso a paso en `datos/COMO-CARGAR-BILLETERAS.md`. Se edita `datos/billeteras.json` y se corre
`npm run datos:billeteras`, que revisa el archivo y solo publica si está todo bien. Si una billetera invierte en un
fondo (`"tipo": "fondo"` con su `codigo_cafci`), el rendimiento real se calcula solo, todos los días, con CAFCI.

## Logos

- **Se muestra solo el isotipo** (el símbolo, sin el nombre escrito), en una caja cuadrada: el nombre ya va al lado.
- **Bancos:** `public/logos/bancos-iso/<código BCRA de 5 dígitos>.*`: el logo vectorial o el ícono grande del sitio
  oficial; si el sitio solo tiene uno chico, el ícono de la app oficial del banco en Google Play; y si no, el
  símbolo recortado del logo del BCRA.
- **Calidad:** cada logo necesita al menos 72 px de origen (la caja mide 36 px y las pantallas actuales usan el
  doble de píxeles). Si no, se ve borroso. Los logos completos del BCRA (con nombre) quedan guardados en
  `public/logos/bancos/` pero no se usan.
- **Billeteras y gestoras:** `public/logos/empresas/`, bajados del sitio oficial de cada empresa (Ualá: imagen
  enviada por la autora).
- **Qué logo usa cada empresa:** `src/data/logos.ts`. Las gestoras que pertenecen a un banco usan el logo del banco.
- **Para agregar uno:** guardá la imagen en `public/logos/empresas/` (PNG o SVG, cuadrada, idealmente 180 px o más)
  y sumala en `EMPRESAS` y en `GESTORA_A_EMPRESA` (o en el `id` de la billetera).
- Si una empresa no tiene logo, el sitio muestra sus iniciales.

## Logo

"Rinde" en Manrope ExtraBold, con un triángulo verde en lugar del punto de la "i". Archivos en `public/marca/`:

- `rinde.svg`: para fondos claros (letras `#0f5e6e`, triángulo `#22a06b`).
- `rinde-blanco.svg`: para fondos oscuros (letras blancas, triángulo `#7ee2b0`).
- `rinde-mono.svg`: un solo color (`#0f5e6e`). Por ahora sin uso.

`src/components/Marca.astro` los muestra en el menú, el encabezado y el pie: `<Marca />` usa `rinde.svg` y
`<Marca fondo="oscuro" />` usa `rinde-blanco.svg`. Hoy los tres lugares tienen fondo claro. La imagen del día para
redes también toma `rinde.svg`.

**Fuente del logo:** `scripts/marca/generar_logo.py` (Python con `fontTools`). Lee la tipografía de
`package/files/manrope-latin-800-normal.woff` (la del paquete `@fontsource/manrope`) y escribe los tres SVG en una
carpeta `i1/`; después se copian a `public/marca/`. Esta compu no tiene Python: se corre donde lo haya.

`scripts/marca/logo.mjs` ya no genera el logo: queda solo para el ícono de pestaña (`public/favicon.svg` y
`public/apple-touch-icon.png`), que todavía es la "e" con flecha del logo anterior hasta que se defina el nuevo.

## Imagen del día para redes

`src/lib/imagen-redes.ts` arma dos imágenes con el ranking en pesos de la página Hoy (hasta 30 días):
`/redes/posteo.png` (1080 × 1350, feed de Instagram) y `/redes/historia.png` (1080 × 1920, deja libres arriba y
abajo las zonas que tapa Instagram). Se regeneran en cada publicación, o sea todos los días con los datos nuevos.
La página `/redes` (fuera del menú) las muestra con botón de descarga y un texto sugerido para copiar.
Se dibujan con satori y resvg, con las tipografías Manrope e Inter de `@fontsource`.

## Letras y bonos del Tesoro (Secretaría de Finanzas)

`scripts/finanzas/licitaciones.mjs` lee los "Resultado de la licitación" de la Secretaría de Finanzas en
argentina.gob.ar (licencia Creative Commons Atribución 4.0), guarda una copia por licitación en
`datos/finanzas/licitaciones/` y genera `src/data/licitaciones.json` con el último resultado de cada título vigente.
Son **tasas de corte de licitación, no precios de mercado**.

**Qué no se publica y por qué:** los precios de mercado de letras y bonos, las tasas de caución y el dólar MEP
salen de BYMA, que no autoriza su uso sin licencia y no ofrece sus APIs a particulares (respuesta de BYMA por mail,
2/12/2026). El riesgo país (JP Morgan) tampoco tiene fuente oficial de uso libre.

## Datos del BCRA e INDEC

`npm run datos:bcra` (`scripts/bcra/actualizar.mjs`) genera `src/data/bcra.json` con:

- **Series de la API oficial del BCRA** (Estadísticas Monetarias v4.0, pública y sin clave): dólar mayorista
  Com. A 3500 (serie 5), TAMAR (44), BADLAR (7), tasa promedio de plazo fijo a 30 días (12), plazo fijo en dólares
  (1193), inflación mensual e interanual del INDEC (27 y 28) y expectativa de inflación del REM (29).
- **Comparador de plazos fijos online** del BCRA: tasa para clientes y no clientes de cada banco. El BCRA no
  guarda historial de esta tabla, así que se guarda una copia por día en `datos/bcra/plazos-fijos/`.

`src/lib/datos.ts` junta todas las fuentes (BCRA, CAFCI y lo que todavía es de ejemplo en `src/data/hoy.json`)
y es lo que usan las páginas.

## Datos de CAFCI

`npm run datos` hace dos cosas:

1. **Descarga** (`scripts/cafci/descargar.mjs`): baja la planilla diaria desde el botón "Descargar" de cafci.org.ar
   y la guarda en `datos/cafci/planillas/` con su nombre original (`AAAAMMDD_Planilla_Diaria_A.xlsx`).
   Si ya estaba, no la vuelve a bajar.
2. **Procesa** (`scripts/cafci/procesar.mjs`):
   - Pasa cada planilla nueva a `datos/cafci/historial/AAAA-MM-DD.json.gz` (una fila por clase, comprimido). **Este historial es
     la base de los gráficos, la volatilidad y los rendimientos a 7 días: no hay que borrarlo.**
   - Genera `src/data/fondos.json` con las mejores clases por categoría, los flujos del día y las exclusiones.

Reglas de calidad (editables en `REGLAS`, dentro de `procesar.mjs`): se excluyen clases sin dato del día, con
cuotaparte sin cambios, solo para inversores calificados, con mínimo alto (institucionales), con patrimonio chico
y con saltos atípicos. Estos últimos quedan listados en `revisar` dentro de `fondos.json` para mirarlos a mano.

### Carga automática

CAFCI publica la planilla los días hábiles, alrededor de las 20:15, y **solo deja descargar la del último día**: un
día que no se baja se pierde del historial.

**Desde el 2/12/2026 esta tarea está desactivada:** la carga la hace GitHub Actions (ver abajo). Se puede
reactivar con `Enable-ScheduledTask -TaskName "Web corto plazo - CAFCI diario"`, pero no conviene tener las dos.

Una tarea del Programador de tareas de Windows, **"Web corto plazo - CAFCI diario"**, corre
`scripts/cafci/tarea-diaria.ps1`:

- de lunes a viernes a las 21:30, y
- de martes a sábado a las 9:00, por si la compu estaba apagada a la noche.

Si la compu estaba apagada a esa hora, corre apenas se prende. Si la planilla ya estaba bajada, no hace nada.
Cada ejecución queda anotada en `datos/cafci/registro.log` (termina en `--- OK` o `--- ERROR`).

Comandos útiles:

```powershell
Start-ScheduledTask -TaskName "Web corto plazo - CAFCI diario"      # correrla ahora
Get-ScheduledTaskInfo -TaskName "Web corto plazo - CAFCI diario"    # última y próxima ejecución
Unregister-ScheduledTask -TaskName "Web corto plazo - CAFCI diario" # borrarla
```

### En la nube (GitHub Actions)

`.github/workflows/actualizar-y-publicar.yml` hace lo mismo en GitHub, sin depender de la compu: de lunes a viernes
a las 21:45 y de martes a sábado a las 9:00 corre `npm run datos`, guarda los datos nuevos en el repositorio,
arma el sitio y lo publica en GitHub Pages. También publica cada vez que se sube un cambio.
Antes de editar algo en la compu, conviene traer los datos nuevos con `git pull`.

### Sitio oculto a buscadores

Mientras `indexable` sea `false` en `src/config.ts`, el sitio está online pero pide a Google y a los demás
buscadores que no lo muestren (etiqueta `noindex` y `robots.txt`). Para hacerlo público, cambiarlo a `true`.

## Dónde está cada cosa

| Archivo | Qué tiene |
|---|---|
| `src/config.ts` | Nombre del sitio (provisorio), secciones del menú, plazos, aviso legal |
| `src/data/hoy.json` | Datos de la página Hoy. **Hoy son de ejemplo**: después los genera la carga automática |
| `src/lib/tasas.ts` | Fórmulas de la metodología (TNA → TEM/TEA, tasa real, le gana / empata / pierde) |
| `src/lib/formato.ts` | Formato argentino de números, porcentajes y fechas |
| `src/styles/global.css` | Colores, tipografías y piezas comunes |
| `src/layouts/Base.astro` | Menú lateral, barra superior con selectores, barra inferior del celular, pie legal |
| `src/pages/index.astro` | Página Hoy |
| `src/pages/fondos/index.astro` | Ranking de fondos (filtros, períodos), comparador y flujos |
| `src/pages/fondos/[codigo].astro` | Ficha de cada clase de fondo (una página por código CAFCI) |
| `src/pages/plazo-fijo.astro` | Plazo fijo banco por banco |
| `src/data/fondos-clases.json` | Todas las clases de las categorías, con motivo de exclusión (lo genera `procesar.mjs`) |
| `src/pages/[seccion].astro` | Páginas provisorias de las secciones que faltan |

## Composición de las carteras

La ficha de cada fondo de los rankings muestra en qué está invertido (gráfico de anillo con la lista de porcentajes).
En los money market, debajo van sus principales tenencias (los activos puntuales: qué bancos, qué títulos).
Los money market salen de la ficha regulatoria de CAFCI; el resto, de la ficha técnica en el sitio de cada gestora
(cada fondo cita su fuente y fecha). Se carga a mano una vez por mes en `datos/carteras.json`: ver
`datos/COMO-CARGAR-CARTERAS.md`. Los fondos sin dato muestran "Sin dato".

## Según tu perfil

`src/pages/perfil.astro`: test educativo de 6 preguntas (horizonte, objetivo, tolerancia a bajas, reserva para
imprevistos, estabilidad de ingresos y experiencia). Cada respuesta suma 0, 1 o 2 puntos: hasta 4 es conservador,
de 5 a 8 moderado y 9 o más agresivo. Hay topes: si la plata se necesita en menos de un mes o no se aceptan bajas,
el perfil queda en conservador; si es la única reserva para imprevistos, como máximo moderado (el resultado lo explica).
Cada perfil muestra solo **tipos** de instrumentos, con sus riesgos y el enlace a su ranking; nunca fondos ni especies.
El test corre en el navegador y no guarda nada. Fondos acepta `/fondos?categoria=<id>` para abrir una categoría.

## Vista común y modo análisis

El sitio **informa, no califica**. En la vista común, la comparación con la inflación (o con el plazo fijo en dólares)
es solo el dato: la diferencia en puntos porcentuales, en gris (`RefInflacion.astro` y `etiquetaRef` en
`fondos/index.astro`). Las etiquetas "Le gana / Empata / Por debajo", el resaltado de la barrita y las columnas
técnicas aparecen en **modo análisis** (clases `solo-simple` / `solo-analisis` de `global.css`). No hay podio: las
listas van ordenadas con el criterio a la vista. La imagen para redes sigue el mismo criterio.

## Mercado (contexto)

Página `/mercado`: dólar oficial, reservas, depósitos en dólares del sector privado, TAMAR/BADLAR/plazo fijo e inflación,
con historia desde 2024; flujos de todos los fondos por tipo y moneda; y la agenda económica.

- `scripts/bcra/historia.mjs` → `src/data/bcra-historia.json` (API del BCRA, un dato por semana; el dólar también día por
  día, para las referencias de los fondos dólar linked). Corre con `npm run datos`.
- `scripts/cafci/flujos.mjs` → `src/data/flujos.json`: suma los flujos de todo `datos/cafci/historial`. El historial empieza
  el 30/11/2026, así que la tendencia se va a ver a medida que se acumulen días.
- `datos/calendario.json`: **carga manual** de fechas oficiales (INDEC, Secretaría de Finanzas, Reserva Federal, feriados),
  cada una con su fuente. Hay que sumar el cronograma de licitaciones 2027, los feriados 2027 y el calendario del INDEC del
  segundo semestre de 2027 cuando se publiquen.

## Base de comparación de los fondos

`datos/bases-fondos.json` + `src/lib/bases.ts`: cada fondo tiene una base (money market, tasa fija, CER, dólar linked,
TAMAR, deuda de empresas, bonos en dólares, varias), tomada de la composición semanal de cartera de la CNV. En el
ranking es el filtro «Tipo de fondo». Los dólar linked se comparan con la suba del dólar oficial en el mismo período y los TAMAR con la TAMAR;
el resto, con la inflación. Lo que no está cargado queda «Sin clasificar». Cómo cargar: `datos/COMO-CARGAR-CARTERAS.md`.

## Mercado: contexto local y externo

`scripts/contexto/historico.mjs` (`npm run datos:contexto`, corre dentro de `npm run datos`) genera `src/data/contexto.json`:
- Externo: cada cambio de la tasa de la Reserva Federal (https://www.federalreserve.gov/monetarypolicy/openmarket.htm)
  y la BADLAR semanal desde 2015 (BCRA).
- Local: dólar oficial (BCRA, serie 5), BADLAR (serie 7) y dólar MEP (ArgentinaDatos, **fuente no oficial**, desde
  oct-2018) 30 días antes y después de cada elección nacional desde 2011 (fechas: Dirección Nacional Electoral).
  Para sumar una elección, agregala a la lista `ELECCIONES` del script.

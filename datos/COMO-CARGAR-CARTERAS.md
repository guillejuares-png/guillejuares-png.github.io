# Cómo cargar la composición de las carteras (una vez por mes)

La composición de los fondos money market sale de la **ficha regulatoria de CAFCI** (Comparador RG1121).
El dato es de **fin de mes** y CAFCI lo publica en los primeros días del mes siguiente.

El sitio de CAFCI no permite lecturas automáticas (bloquea a los programas que no son un navegador), así que
**no se descarga en GitHub Actions**. Se carga a pedido, una vez por mes, leyendo la ficha en el navegador.
Para pedirlo, alcanza con decir: **"actualizá las carteras"**.

## Qué fondos se cargan

Los fondos que aparecen en los rankings del sitio. Los money market salen de CAFCI; el resto (renta fija T+1, dólares)
y los money market que no están en el comparador salen de la **ficha técnica de la gestora** (ver más abajo).
Lo que no se encuentra queda en "Sin dato".
La composición es la misma para todas las clases de un fondo, así que se carga una vez por fondo.

## Pasos

1. Entrar a https://estadisticas.cafci.org.ar/v2/fondos-mercado-de-dinero y buscar cada fondo.
2. Abrir su ficha regulatoria con la última fecha de fin de mes. La dirección tiene esta forma:
   `https://estadisticas.cafci.org.ar/v2/fondos/{ID_FONDO}/ficha-regulatoria?clase=...&fecha=AAAA-MM-DD`
3. Copiar la tabla de composición de la cartera (nombre del activo y %) **tal cual** figura en la ficha.
4. Actualizar `datos/carteras.json`:
   - `fecha`: el fin de mes de la ficha (AAAA-MM-DD).
   - `cargado`: el día en que se cargó.
   - Para cada fondo: `fondo` (el nombre exacto de la planilla diaria de CAFCI), `id_cafci` y `composicion`.
5. Revisar que cada composición sume cerca de 100.
6. `npm run build`, mirar un par de fichas de fondos y publicar (commit + push).

## Reglas

- **Nunca inventar ni estimar.** Si un fondo no está en el comparador o el campo viene vacío, no se carga:
  el sitio muestra "Sin dato".
- La fuente siempre se cita: "Fuente: CAFCI, ficha regulatoria al DD/MM/AAAA" (el sitio lo arma solo).
- Los nombres de los activos se agrupan en `src/lib/carteras.ts` (`EQUIVALENCIAS`). Si aparece un nombre nuevo,
  se suma ahí; si no, queda en "Otros".

## Fondos que no están en CAFCI: ficha técnica de la gestora

Se entra al sitio oficial de la gestora, se busca el fondo por su nombre y se abre su ficha técnica (factsheet, a veces
en PDF). Se copia la tabla de composición **tal cual**. En `datos/carteras.json`, cada uno de estos fondos lleva además:

- `id_cafci`: `null`.
- `fecha`: la fecha de la ficha (no siempre es fin de mes).
- `fuente`: gestora y tipo de documento, por ejemplo `"Delta Asset Management, ficha del fondo"`.
- `url_fuente`: la página del fondo en el sitio de la gestora.
- `nota` (opcional): aclaraciones que se muestran debajo del gráfico (por ejemplo, porcentajes negativos o redondeados).

Si la ficha trae un porcentaje negativo ("otros activos netos"), se carga igual: el sitio lo descuenta de "Otros" o,
si queda negativo, no lo dibuja. Hay que aclararlo en `nota`.

Dónde está cada ficha (al 07/12/2026):

| Fondo | Dónde |
|---|---|
| MAF Liquidez | marivafondos.com.ar → MAF Liquidez → "fact sheet" (PDF) |
| Delta Patrimonio I, Delta Ahorro Dólares | deltaam.com.ar → página del fondo → "Principales tenencias" |
| Allaria Dólar Ahorro Plus | allariafondos.com.ar → el fondo → "Factsheet" (PDF) |
| Cocos Ahorro Dólares | cocos.capital → el fondo → "Factsheet" |
| MEGAQM Renta Dólares | megaqm.com.ar → el fondo → "Ficha de Producto" (PDF) |
| Argenfunds Renta Capital | argenfunds.com.ar → el fondo → "Composición" |

Sin ficha con composición (07/12/2026): Transatlantica Liquidez Pesos y MAF Gestión Activa III (no figuran en el sitio
de Mariva), Optimum Total Return (no figura en el sitio de Santander), Quiron Fixed Income (no se encontró el sitio de
la gestora), Parakeet Dinámico (la página del fondo no muestra la cartera) e IAM Retorno Dólares (BIND publica
reglamento y calificación, pero no ficha técnica).

## Principales tenencias

La misma ficha trae el gráfico "Principales tenencias" (los 9 activos más grandes y "Otros"). Se cargan en
`tenencias` de cada fondo, con el nombre **tal cual** lo escribe CAFCI (por ejemplo `"Pzo Fi $ Bco Nacion": 11.96`).
El sitio los pasa a un nombre legible ("Banco Nación · Plazo fijo en pesos") con las reglas de `src/lib/carteras.ts`;
si aparece una abreviatura de banco nueva, se suma en `BANCOS`. Lo que no encaja en ninguna regla se muestra como viene.

## Base de comparación de cada fondo (`datos/bases-fondos.json`)

Sirve para no comparar peras con manzanas: un fondo dólar linked se mide contra la suba del dólar oficial, uno TAMAR
contra la TAMAR, y el resto contra la inflación. En el ranking aparece como filtro («Base de comparación») y como
etiqueta debajo del nombre del fondo.

- Los money market y los fondos en dólares se clasifican solos, por su categoría.
- Si el nombre lo dice («Cobertura», «Dólar linked», «CER», «TAMAR»), también.
- El resto queda **Sin clasificar** hasta que se cargue a mano. No se adivina.

Para cargar uno, con la ficha de la gestora a la vista, agregá una entrada con el nombre del fondo tal como figura en CAFCI:

```json
"Nombre del fondo": {
  "base": "dolar_linked",
  "fuente": "Gestora, ficha del fondo al 30/11/2026: lo que justifica la base",
  "url": "https://…"
}
```

Bases posibles: `tasa_fija`, `cer`, `dolar_linked`, `tamar`, `mixta` (varias bases sin una que predomine).
Regla práctica: si una base pesa más del 60% de la cartera, esa es la base; si no, `mixta`.

# Cómo cargar la composición de las carteras (una vez por mes)

La composición de los fondos money market sale de la **ficha regulatoria de CAFCI** (Comparador RG1121).
El dato es de **fin de mes** y CAFCI lo publica en los primeros días del mes siguiente.

El sitio de CAFCI no permite lecturas automáticas (bloquea a los programas que no son un navegador), así que
**no se descarga en GitHub Actions**. Se carga a pedido, una vez por mes, leyendo la ficha en el navegador.
Para pedirlo, alcanza con decir: **"actualizá las carteras"**.

## Qué fondos se cargan

Solo los fondos money market que aparecen en los rankings del sitio. El resto muestra "Sin dato".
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

## Fondos sin dato al 30/11/2026

No están en el comparador: MAF Liquidez, Transatlantica Liquidez Pesos e IAM Retorno Dólares.

## Principales tenencias

La misma ficha trae el gráfico "Principales tenencias" (los 9 activos más grandes y "Otros"). Se cargan en
`tenencias` de cada fondo, con el nombre **tal cual** lo escribe CAFCI (por ejemplo `"Pzo Fi $ Bco Nacion": 11.96`).
El sitio los pasa a un nombre legible ("Banco Nación · Plazo fijo en pesos") con las reglas de `src/lib/carteras.ts`;
si aparece una abreviatura de banco nueva, se suma en `BANCOS`. Lo que no encaja en ninguna regla se muestra como viene.

# Cómo cargar las billeteras (una vez por semana)

Los datos están en `datos/billeteras.json`. Se puede abrir con el Bloc de notas o con VS Code.

## Pasos

1. Entrá al sitio oficial de cada billetera (la página de legales, tasas o "rendimientos").
2. Actualizá en el archivo: `tna_publicada`, `tope`, `condiciones`, `fuente_url` y `verificado` (la fecha de hoy).
3. Guardá y corré en PowerShell, dentro de la carpeta `web`:

   ```powershell
   npm run datos:billeteras
   ```

   Si algo está mal escrito, te dice qué y dónde. Si está todo bien, dice "OK".

## Qué va en cada campo

| Campo | Qué poner | Ejemplo |
|---|---|---|
| `id` | Nombre corto, sin espacios ni tildes. No lo cambies una vez creado. | `"naranja-x"` |
| `nombre` | Cómo se muestra en la web. | `"Naranja X"` |
| `activa` | `true` para mostrarla, `false` para ocultarla. | `true` |
| `moneda` | `"ARS"` o `"USD"`. | `"ARS"` |
| `tipo` | `"fondo"` si invierte en un fondo money market, `"cuenta_remunerada"` si es un depósito en un banco. | `"fondo"` |
| `codigo_cafci` | Solo si es `"fondo"`: el código de la clase del fondo. Lo ves en la ficha del fondo en la web (`/fondos/1982`) o al final de la ficha ("Código CAFCI"). Si es cuenta remunerada: `null`. | `1982` |
| `tna_publicada` | La TNA que publica la billetera, **como decimal**: 24% se escribe `0.24`. Si no la publica: `null`. | `0.24` |
| `tope` | Monto máximo que rinde, en pesos y sin puntos. Sin tope: `null`. | `1000000` |
| `condiciones` | Texto corto con lo importante. | `"Rinde hasta $1.000.000"` |
| `tna_hasta` | Opcional. Si la billetera solo publica una tasa máxima con condiciones (ej. «hasta 24%»), va acá como decimal y `tna_publicada` queda en `null`. | `0.24` |
| `nota` | Opcional. Por qué no entra en el ranking (se muestra tal cual). | `"No publica la tasa base."` |
| `sin_tope` | Opcional. `true` solo si la billetera dice explícitamente que no hay tope: así se muestra «Sin tope» en vez de «Sin dato». | `true` |
| `fuente_url` | La dirección de la página de donde sacaste el dato. | `"https://..."` |
| `verificado` | Fecha en que lo revisaste, como `"AAAA-MM-DD"`. | `"2026-12-07"` |

## Reglas

- Los textos van **entre comillas**; los números, `true`, `false` y `null`, **sin comillas**.
- Los decimales van con **punto** (`0.24`), no con coma.
- Entre un campo y el siguiente va una coma, pero **no** después del último.
- **Billeteras que son un fondo:** la web calcula el rendimiento real con los datos de CAFCI todos los días, aunque no cargues la tasa. La tasa publicada sirve para mostrar la diferencia entre lo que la billetera dice y lo que efectivamente rindió.
- **Ranking:** entran los fondos con `codigo_cafci` válido (manda lo que rindió según CAFCI) y las cuentas remuneradas con `tna_publicada` y `verificado`. Las demás billeteras activas se muestran aparte, en «no entran en el ranking», con su `nota` y `condiciones`. Si un fondo no tiene clase confirmada en el sitio oficial, dejá `codigo_cafci` en `null`: no lo adivines.
- **Datos viejos:** si un dato tiene más de 7 días, la web lo marca como posiblemente desactualizado.

## Para agregar una billetera nueva

Copiá el bloque de "Ejemplo de cuenta remunerada" (de `{` a `}`), pegalo después del último, poné una coma entre
los dos bloques y completá los datos.

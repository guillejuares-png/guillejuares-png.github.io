// Glosario · spec §5.9. El `id` es el ancla (/aprende#id) que usan los tooltips de <Termino>.
// BORRADOR: textos para revisar por la autora antes de publicar.

export type Entrada = { id: string; termino: string; def: string; ejemplo?: string; ver?: string[] };

// Grupos del glosario, en el orden en que se muestran. Un término sin grupo cae en «Otros».
export const GRUPOS: { id: string; titulo: string; terminos: string[] }[] = [
  { id: 'tasas', titulo: 'Tasas y rendimiento', terminos: ['tna', 'tem', 'tea', 'interes-compuesto', 'tasa-real', 'tamar', 'tir'] },
  { id: 'economia', titulo: 'Inflación y economía', terminos: ['inflacion', 'rem', 'riesgo-pais'] },
  { id: 'fondos', titulo: 'Fondos', terminos: ['fci', 'cuotaparte', 'clase', 'money-market', 'renta-variable', 't1', 'honorarios', 'flujos', 'sociedad-gerente', 'sociedad-depositaria'] },
  { id: 'instrumentos', titulo: 'Plazo fijo, letras y bonos', terminos: ['plazo-fijo', 'plazo-fijo-uva', 'caucion', 'lecap', 'boncap', 'cer', 'dolar-linked', 'duration'] },
];

export const GLOSARIO: Entrada[] = [
  {
    id: 'tna', termino: 'TNA (tasa nominal anual)',
    def: 'Es la tasa que publican bancos, billeteras y brokers. Indica cuánto pagaría la inversión en un año sin reinvertir los intereses. Sirve para informar, pero no para comparar opciones entre sí: para eso hay que pasarla a TEM o TEA.',
    ejemplo: 'Un plazo fijo al 24% de TNA a 30 días paga 24 × 30 / 365 = 1,97% en el mes.',
    ver: ['tem', 'tea'],
  },
  {
    id: 'tem', termino: 'TEM (tasa efectiva mensual)',
    def: 'Es lo que efectivamente gana tu inversión en un mes, teniendo en cuenta cada cuánto se cobran los intereses. Es la forma correcta de comparar una inversión con la inflación mensual, y la medida con la que ordenamos los rankings.',
    ver: ['tna', 'inflacion'],
  },
  {
    id: 'tea', termino: 'TEA (tasa efectiva anual)',
    def: 'Es lo que ganarías en un año si reinvirtieras los intereses cada vez que los cobrás, con la tasa sin cambios. Con plazos menores a un año es mayor que la TNA, y la diferencia crece cuanto más seguido se cobran los intereses.',
    ver: ['tna', 'interes-compuesto'],
  },
  {
    id: 'interes-compuesto', termino: 'Interés compuesto',
    def: 'Es ganar intereses sobre los intereses: cuando los dejás invertidos, el período siguiente rinden junto con el capital. Con interés simple los retirás y el capital queda igual.',
  },
  {
    id: 'tasa-real', termino: 'Tasa real',
    def: 'Es el rendimiento descontada la inflación: cuánto crece tu poder de compra. Si es positiva, le ganaste a la inflación; si es negativa, con lo que cobraste podés comprar menos que antes.',
    ejemplo: 'Tasa real = (1 + TEM) / (1 + inflación mensual) − 1.',
  },
  {
    id: 'inflacion', termino: 'Inflación (IPC)',
    def: 'Es la suba promedio de los precios. En Argentina la mide el INDEC con el Índice de Precios al Consumidor (IPC) y la publica a mediados del mes siguiente. Por eso comparamos con la inflación del último mes publicado, no con la del mes en curso.',
  },
  {
    id: 'fci', termino: 'Fondo común de inversión (FCI)',
    def: 'Es una inversión colectiva: mucha gente pone plata y una sociedad gerente la invierte según un reglamento. Cada persona tiene cuotapartes, y su valor sube o baja según lo que pase con lo que compró el fondo. No es un depósito bancario.',
    ver: ['cuotaparte', 'sociedad-gerente'],
  },
  {
    id: 'cuotaparte', termino: 'Cuotaparte',
    def: 'Es cada una de las partes en que se divide un fondo. Cuando invertís, comprás cuotapartes; cuando rescatás, las vendés al valor del día. El rendimiento de un fondo es lo que varió el valor de la cuotaparte. CAFCI informa el valor cada mil cuotapartes.',
  },
  {
    id: 'clase', termino: 'Clase (de un fondo)',
    def: 'Un mismo fondo puede tener varias clases (A, B, C…). Todas invierten en la misma cartera, pero cambian el mínimo para entrar, los honorarios o a quién están dirigidas (personas, empresas, inversores institucionales). Por eso dos clases del mismo fondo pueden rendir distinto.',
  },
  {
    id: 'sociedad-gerente', termino: 'Sociedad gerente',
    def: 'Es la empresa que administra el fondo: decide en qué invertir dentro de lo que permite el reglamento. Cobra honorarios por eso.',
  },
  {
    id: 'sociedad-depositaria', termino: 'Sociedad depositaria',
    def: 'Es la entidad (generalmente un banco) que custodia los activos del fondo y controla a la sociedad gerente. Separar las dos funciones protege a quienes invierten.',
  },
  {
    id: 'honorarios', termino: 'Honorarios y comisiones',
    def: 'Los honorarios son lo que cobran la sociedad gerente y la depositaria cada año, y ya están descontados del valor de la cuotaparte. Las comisiones de ingreso y de rescate se cobran aparte cuando entrás o salís, y no están incluidas en los rendimientos que publica CAFCI.',
  },
  {
    id: 'money-market', termino: 'Money market (fondo de mercado de dinero)',
    def: 'Es un fondo de muy corto plazo que invierte en plazos fijos, cuentas remuneradas y cauciones. Se puede rescatar en el día y su valor casi no baja. Es el tipo de fondo que usan la mayoría de las billeteras virtuales. No tiene seguro de depósitos.',
    ver: ['t1'],
  },
  {
    id: 'renta-variable', termino: 'Fondo de renta variable',
    def: 'Es un fondo que invierte sobre todo en acciones (de empresas argentinas o del exterior). Su valor sube y baja con el precio de esas acciones, todos los días, y se puede perder plata. Por eso no se compara con un plazo fijo o un money market: se suele usar pensando en varios años.',
    ver: ['cuotaparte', 'fci'],
  },
  {
    id: 'rem', termino: 'REM (Relevamiento de Expectativas de Mercado)',
    def: 'Encuesta que el BCRA hace todos los meses a consultoras, bancos y centros de estudio sobre lo que esperan de la inflación, el dólar, las tasas y la actividad. Se publica la mediana de las respuestas. Es lo que esperan los analistas, no un pronóstico del BCRA.',
  },
  {
    id: 't1', termino: 'T+0, T+1, T+2 (plazo de rescate)',
    def: 'Indica cuántos días hábiles tarda en llegar la plata cuando rescatás un fondo. T+0 es en el día; T+1, al día hábil siguiente; T+2, a los dos días hábiles.',
  },
  {
    id: 'plazo-fijo', termino: 'Plazo fijo',
    def: 'Es un depósito en un banco por un plazo determinado (como mínimo 30 días) a una tasa que se conoce desde el principio. No se puede retirar antes del vencimiento. Tiene seguro de depósitos hasta un tope por persona y por banco.',
  },
  {
    id: 'plazo-fijo-uva', termino: 'Plazo fijo UVA',
    def: 'Es un plazo fijo que ajusta por inflación (a través de la UVA, una unidad que sigue al CER) y además paga una tasa. Tiene un plazo mínimo más largo que el tradicional. Consultá las condiciones vigentes en el BCRA.',
    ver: ['cer'],
  },
  {
    id: 'caucion', termino: 'Caución',
    def: 'Es un préstamo de muy corto plazo (desde 1 día) que se hace a través de la bolsa con un broker. Quien coloca la plata cobra una tasa, y quien la toma deja títulos como garantía. El mercado actúa como contraparte, por eso el riesgo es bajo.',
  },
  {
    id: 'lecap', termino: 'LECAP',
    def: 'Son letras del Tesoro a tasa fija y corto plazo. Se compran con descuento y al vencimiento pagan un valor fijo conocido de antemano: la diferencia es la ganancia. Si las vendés antes, el precio puede haber subido o bajado.',
    ver: ['boncap', 'tir'],
  },
  {
    id: 'boncap', termino: 'BONCAP',
    def: 'Son bonos del Tesoro que funcionan como una LECAP pero a plazos más largos. Cuanto más largo el plazo, más se mueve el precio cuando cambian las tasas.',
    ver: ['lecap', 'duration'],
  },
  {
    id: 'cer', termino: 'CER (bonos que ajustan por inflación)',
    def: 'El Coeficiente de Estabilización de Referencia sigue a la inflación, con un rezago. Los bonos CER ajustan su capital por ese coeficiente y además pagan una tasa: por eso su rendimiento se expresa como «inflación + X%».',
  },
  {
    id: 'dolar-linked', termino: 'Dólar linked',
    def: 'Son bonos que ajustan su capital por el tipo de cambio oficial mayorista (Comunicación A 3500) pero se pagan en pesos. Sirven para cubrirse de una suba del dólar oficial.',
  },
  {
    id: 'tamar', termino: 'TAMAR',
    def: 'Es la tasa promedio que pagan los bancos privados por plazos fijos de $1.000 millones o más (depósitos mayoristas). La publica el BCRA todos los días y se usa como referencia para algunos bonos y préstamos.',
  },
  {
    id: 'tir', termino: 'TIR (tasa interna de retorno)',
    def: 'Es el rendimiento anual que obtenés si comprás un bono al precio de hoy y lo mantenés hasta el vencimiento, cobrando todo lo prometido. Sirve para comparar bonos con distintos plazos y pagos.',
  },
  {
    id: 'duration', termino: 'Duration',
    def: 'Es el plazo promedio en que recuperás tu inversión en un bono. También mide cuánto se mueve su precio cuando cambian las tasas: a mayor duration, más sube o baja.',
  },
  {
    id: 'riesgo-pais', termino: 'Riesgo país',
    def: 'Es la diferencia entre la tasa que pagan los bonos argentinos en dólares y la de los bonos del Tesoro de Estados Unidos, medida en puntos básicos (100 puntos = 1%). Lo calcula JP Morgan (índice EMBI). Cuanto más alto, más desconfianza hay en que el país pague.',
  },
  {
    id: 'flujos', termino: 'Flujos (suscripciones netas)',
    def: 'Es la plata que entra a un fondo menos la que sale. Un flujo positivo significa que entró plata nueva; uno negativo, que la gente retiró más de lo que puso. No tiene que ver con el rendimiento.',
  },
];

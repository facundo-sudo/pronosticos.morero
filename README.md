# Pronósticos MORERO

Página web que analiza los distintos pronósticos del clima para la zona de MORERO Semillas y Cereales S.A. y arma un pronóstico propio, como lo haría un climatólogo.

## Publicar en Vercel

Importar este repositorio en Vercel y aceptar. No hay que configurar nada: es una página estática, sin base de datos propia ni claves.

## Cómo se usa

1. **Lugar**: viene Tres Lomas. Se puede buscar otra localidad o usar la ubicación del celular; los lugares quedan guardados.
2. **Pronóstico del climatólogo**: indicadores de la semana contra lo normal, avisos (heladas, calor, lluvias fuertes, viento) y el informe escrito: situación general, próximos 3 días, resto de la semana, segunda semana, lluvias, riesgos, recomendaciones para el campo y qué tan seguro es.
3. **Día por día**: tabla de 15 días con mínima, máxima, lluvia, rango probable, probabilidad, ráfagas y confianza, más gráficos de temperaturas (con el rango entre modelos y la normal), lluvia y probabilidad.
4. **Comparación entre pronósticos**: lo que dice cada fuente día por día (lluvia, máxima, mínima o ráfagas), marcando con ▲ / ▼ la que se separa del consenso, y la lluvia de la semana según cada una.
5. **Ventanas para pulverizar**: hora por hora para 5 días (viento, Delta T, calor y lluvia). Tocando una casilla se ve el detalle.
6. **Lluvias**: últimos 30 días, próximos 14 y lo normal. Se pueden cargar las lluvias del pluviómetro a mano o con un Excel (columnas Fecha y Lluvia mm).
7. **Fuentes**: los modelos que se leen solos y las páginas que agregues. Las páginas web no dejan que otra página lea sus datos, así que se agregan con su link y se copian sus valores en «Cargar valores», se lee una captura de pantalla (ver abajo) o se sube un Excel ( Fecha, Fuente, Mínima, Máxima, Lluvia mm, Probabilidad %). Cuentan en el consenso según la confianza que se les ponga. En «¿Qué páginas conviene agregar?» está la recomendación.
8. **¿Qué modelo acierta más?**: cada día que se abre la página se guarda lo que dijo cada modelo; cuando esos días pasan se compara con lo que ocurrió (el pluviómetro, si se cargó). Con 7 días o más comparados, el consenso le da más peso a los que aciertan.
9. **Descargar PDF** (con el logo), **Descargar Excel** y **Copiar para WhatsApp**. Al bajar el PDF el informe queda en «Informes guardados», desde donde se puede volver a ver o bajar.

## De dónde salen los datos

- Modelos ECMWF (Europa), GFS (EE.UU.), ICON (Alemania), UKMO (Reino Unido), GEM (Canadá), ARPEGE (Francia) y JMA (Japón), más 82 corridas de ensamble (ECMWF y GFS) para la probabilidad de lluvia, a través de [Open-Meteo](https://open-meteo.com/) (gratuito, sin clave, licencia CC BY 4.0).
- **SMN** (datos abiertos, sin clave): se busca la estación más cercana (para Tres Lomas, Trenque Lauquen, a 56 km). Se usan su pronóstico a 5 días, cuando el SMN lo publica (hay días en que el archivo viene vacío), y las temperaturas medidas, que sirven para ver qué modelo acierta más.
- **Alertas del SMN** (canal oficial CAP, CC BY 4.0): si hay una alerta vigente que toca el lugar, aparece arriba de todo en rojo, en los avisos, en el informe, en el PDF y en el texto de WhatsApp. Mientras la página está abierta se revisa cada 20 minutos y avisa si aparece una nueva.
- **MET Norway** (Instituto Meteorológico de Noruega, app Yr; gratuito, sin clave, CC BY 4.0). Parte del modelo europeo con correcciones propias, por eso pesa un poco menos.
- El SMN, sus alertas y MET Norway se leen con los archivos de la carpeta `api/`, que Vercel hace funcionar solos (no hay que configurar nada). Abriendo `index.html` directo desde la PC, sin Vercel, esas fuentes no aparecen y el resto funciona igual.
- **Registro de lluvias de Tres Lomas** ([lluvias-tres-lomas.vercel.app](https://lluvias-tres-lomas.vercel.app/), lluvias mensuales desde 1929): para Tres Lomas (hasta 30 km) la lluvia normal sale de ese registro y no de un modelo, y el informe dice cuánto llovió en el mes, en el año y en la campaña (octubre a marzo) contra lo normal a esa fecha, y con cuánto cerraría el mes si se cumple el pronóstico. Se lee solo cada vez que se abre la página: cuando se carga un mes nuevo en esa página, aparece acá.
- Temperaturas normales 2006-2025 del reanálisis ERA5 (y lluvia normal para otros lugares). Se bajan una vez por lugar y quedan guardadas.

### Próximos 7 días y El Niño

- El informe (en pantalla, en el PDF y en el texto para WhatsApp) tiene una franja «Próximos 7 días» con un ícono por día (despejado, algo nublado, nublado, chaparrones, lluvia o tormentas), máxima y mínima, milímetros con su probabilidad y viento con su dirección. Abajo compara la lluvia de la semana con lo que suele llover en esas fechas según el registro de Tres Lomas.
- La sección «Contexto: El Niño y La Niña» lee el índice ONI de la NOAA (gratis, sin clave, se actualiza una vez por mes) y explica qué suele significar para las lluvias de la zona y si la semana va en línea con eso.

### ¿Por qué las páginas que agrego no se actualizan solas?

Sitios como Meteored, weather.com, Weather Underground, Windguru, Freemeteo o Infoclima no dejan que otra página lea sus datos, y los que tienen un servicio de datos piden clave o cobran. Copiarlos automáticamente iría contra sus condiciones de uso y se rompería cada vez que cambian el diseño. Por eso se cargan a mano, con una captura o con Excel. La mayoría muestra los mismos modelos que esta página ya lee sola (ECMWF, GFS, ICON).
- Consenso: temperaturas = promedio ponderado; lluvia = mediana ponderada; probabilidad = acuerdo entre modelos combinado con los ensambles.

### Leer una captura de pantalla

En «Fuentes», el botón **«Pegar captura»** lee la captura copiada (Windows + Shift + S, sin guardarla) y **«Cargar capturas guardadas»** acepta varias juntas; también se pueden arrastrar o pegar con Ctrl+V en cualquier parte de la página. Reconoce de qué sitio es cada una por la dirección que se ve en la barra del navegador (si no se ve, pregunta), agrega la página si todavía no estaba y abre su «Cargar valores» ya completo para revisar y guardar; al guardar pasa a la siguiente. También se puede leer una captura desde «Cargar valores» de una página. Un lector de texto que corre dentro del navegador (Tesseract, gratis y sin clave; la imagen no se sube a ningún lado) busca los días, las temperaturas, los milímetros y la probabilidad y completa la tabla. Los casilleros que completó quedan en amarillo para revisarlos contra la captura antes de guardar.

- Anda bien con las páginas que muestran una lista de días: Freemeteo, Meteored (1–7 y 8–14 días), weather.com (pasa °F a °C) y Weather Underground (10 días).
- No sirve para Windguru (es hora por hora) ni para mapas o gráficos (Windy, Meteoblue). En Infoclima la letra es muy chica: acercar la página (Ctrl y +) antes de la captura.
- Si un número no se puede leer, el casillero queda vacío. La primera vez descarga el lector (unos 6 MB) y tarda un poco más; después lo recuerda.
- En las pruebas con capturas reales leyó bien unos 9 de cada 10 números; por eso hay que revisar.

## Guardado

- Todo queda en el navegador (lugares, páginas, valores cargados, lluvias e informes). Los Excel se leen en el navegador y no se suben a ningún servidor.
- **Nube**: botón «Guardar en la nube» con el mismo correo y contraseña de MORERO del cotizador (mismo proyecto de Supabase, guardado como app `clima`). Si la base ya se creó para el cotizador, no hay que hacer nada más; si no, ver `supabase.sql`.
- **PC**: «Bajar copia a mi PC» descarga un archivo con todo; «Restaurar una copia» lo vuelve a cargar.

## Archivos

- `index.html`, `clima.css`, `clima.js`: la página.
- `lector-capturas.js`: arma la tabla de valores a partir de lo que lee el lector de capturas.
- `api/smn.js`, `api/alertas.js`, `api/metno.js`, `api/enso.js`: leen el SMN, sus alertas, MET Norway y el índice de El Niño de la NOAA (Vercel los ejecuta solos).
- `styles.css`: estilos compartidos con el cotizador (colores bordó #8F131C y gris #5B5B5F).
- `nube.js`, `nube-config.js`, `supabase.sql`: guardado en la nube.
- `logo-morero.png`: logo de la página y del PDF.
- `vendor/`: librerías para leer y escribir Excel (SheetJS) y generar PDF (jsPDF), incluidas para no depender de servicios externos. `vendor/ocr/`: el lector de texto en imágenes (Tesseract.js, licencia Apache 2.0) con el idioma español.

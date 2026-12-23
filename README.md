# Pronósticos MORERO

Página web que analiza los distintos pronósticos del clima para la zona de MORERO Semillas y Cereales S.A. y arma un pronóstico propio, como lo haría un climatólogo.

## Publicar en Vercel

Importar este repositorio en Vercel y aceptar. No hay que configurar nada: es una página estática, sin base de datos propia ni claves.

## Cómo se usa

1. **Lugar**: viene Tres Lomas. Se puede buscar otra localidad o usar la ubicación del celular; los lugares quedan guardados.
2. **Pronóstico del climatólogo**: franja «Próximos 7 días» con íconos del estado del cielo (soleado, nubes y claros, nublado, chaparrones, lluvia, tormentas), máxima y mínima, probabilidad y milímetros de lluvia, y viento con su dirección (también va en el PDF y en el texto para WhatsApp); indicadores de la semana contra lo normal, avisos (heladas, calor, lluvias fuertes, viento) y el informe escrito: situación general, próximos 3 días, resto de la semana, segunda semana, lluvias, riesgos, recomendaciones para el campo y qué tan seguro es.
3. **Día por día**: tabla de 15 días con mínima, máxima, lluvia, rango probable, probabilidad, ráfagas y confianza, más gráficos de temperaturas (con el rango entre modelos y la normal), lluvia y probabilidad.
4. **Comparación entre pronósticos**: lo que dice cada fuente día por día (lluvia, máxima, mínima o ráfagas), marcando con ▲ / ▼ la que se separa del consenso, y la lluvia de la semana según cada una.
5. **Ventanas para pulverizar**: hora por hora para 5 días (viento, Delta T, calor y lluvia). Tocando una casilla se ve el detalle.
6. **Lluvias**: últimos 30 días, próximos 14 y lo normal. Se pueden cargar las lluvias del pluviómetro a mano o con un Excel (columnas Fecha y Lluvia mm).
7. **Fuentes**: los modelos que se leen solos y las páginas que agregues. Las páginas web no dejan que otra página lea sus datos, así que se agregan con su link y se copian sus valores en «Cargar valores» (o con un Excel: Fecha, Fuente, Mínima, Máxima, Lluvia mm, Probabilidad %). Cuentan en el consenso según la confianza que se les ponga. En «¿Qué páginas conviene agregar?» está la recomendación.
8. **¿Qué modelo acierta más?**: cada día que se abre la página se guarda lo que dijo cada modelo; cuando esos días pasan se compara con lo que ocurrió (el pluviómetro, si se cargó). Con 7 días o más comparados, el consenso le da más peso a los que aciertan.
9. **Descargar PDF** (con el logo), **Descargar Excel** y **Copiar para WhatsApp**. Al bajar el PDF el informe queda en «Informes guardados», desde donde se puede volver a ver o bajar.

## De dónde salen los datos

- Modelos ECMWF (Europa), GFS (EE.UU.), ICON (Alemania), UKMO (Reino Unido), GEM (Canadá), ARPEGE (Francia) y JMA (Japón), más 82 corridas de ensamble (ECMWF y GFS) para la probabilidad de lluvia, a través de [Open-Meteo](https://open-meteo.com/) (gratuito, sin clave, licencia CC BY 4.0).
- Normales 1991-2020 del reanálisis ERA5.
- Lluvia real por mes (solo para Tres Lomas): se lee de https://lluvias-tres-lomas.vercel.app/datos.js cada vez que se abre la página; muestra los últimos 12 meses contra la normal 1991-2020 de esa misma serie y suma una línea al informe del climatólogo.
- Ícono del día: sale de la probabilidad y los milímetros del consenso; la nubosidad y las tormentas, del código de tiempo y la cobertura de nubes del modelo principal de Open-Meteo.
- Consenso: temperaturas = promedio ponderado; lluvia = mediana ponderada; probabilidad = acuerdo entre modelos combinado con los ensambles.

## Guardado

- Todo queda en el navegador (lugares, páginas, valores cargados, lluvias e informes). Los Excel se leen en el navegador y no se suben a ningún servidor.
- **Nube**: botón «Guardar en la nube» con el mismo correo y contraseña de MORERO del cotizador (mismo proyecto de Supabase, guardado como app `clima`). Si la base ya se creó para el cotizador, no hay que hacer nada más; si no, ver `supabase.sql`.
- **PC**: «Bajar copia a mi PC» descarga un archivo con todo; «Restaurar una copia» lo vuelve a cargar.

## Archivos

- `index.html`, `clima.css`, `clima.js`: la página.
- `styles.css`: estilos compartidos con el cotizador (colores bordó #8F131C y gris #5B5B5F).
- `nube.js`, `nube-config.js`, `supabase.sql`: guardado en la nube.
- `logo-morero.png`: logo de la página y del PDF.
- `vendor/`: librerías para leer y escribir Excel (SheetJS) y generar PDF (jsPDF), incluidas para no depender de servicios externos.

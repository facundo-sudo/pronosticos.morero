// Estado de El Niño / La Niña según el índice ONI de la NOAA (Centro de Predicción Climática de EE.UU.).
// Gratuito y sin clave. Vercel ejecuta solo este archivo como /api/enso (no hay que configurar nada).
// Se pide desde el servidor porque la NOAA no deja que una página lo lea directo desde el navegador.
// Devuelve: { trimestre: 'SON', anio: 2026, anomalia: 1.9, fase: 'El Niño', intensidad: 'fuerte', ultimos: [...] }

const FUENTE = 'https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt';

// Cada renglón: "SON 2026   28.61   1.92" (trimestre, año, temperatura del mar, anomalía)
function leerOni(texto) {
  const filas = [];
  String(texto).split(/\r?\n/).forEach(function (l) {
    const m = /^\s*([A-Z]{3})\s+(\d{4})\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*$/.exec(l);
    if (m) filas.push({ trimestre: m[1], anio: +m[2], total: +m[3], anomalia: +m[4] });
  });
  return filas;
}

function clasificar(a) {
  const v = Math.abs(a);
  const fase = a >= 0.5 ? 'El Niño' : a <= -0.5 ? 'La Niña' : 'Neutral';
  const intensidad = v >= 2 ? 'muy fuerte' : v >= 1.5 ? 'fuerte' : v >= 1 ? 'moderado' : v >= 0.5 ? 'débil' : '';
  return { fase, intensidad };
}

module.exports = async function (req, res) {
  try {
    const r = await fetch(FUENTE, { headers: { 'User-Agent': 'pronosticos-morero/1.0' } });
    if (!r.ok) throw new Error('La NOAA respondió ' + r.status);
    const filas = leerOni(await r.text());
    if (!filas.length) throw new Error('No se pudo leer el índice');
    const u = filas[filas.length - 1];
    const c = clasificar(u.anomalia);
    res.setHeader('Cache-Control', 's-maxage=43200, stale-while-revalidate=86400');
    res.status(200).json({
      fuente: 'ONI · NOAA CPC', trimestre: u.trimestre, anio: u.anio, anomalia: u.anomalia,
      fase: c.fase, intensidad: c.intensidad,
      ultimos: filas.slice(-6).map(function (f) { return { trimestre: f.trimestre, anio: f.anio, anomalia: f.anomalia }; })
    });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
};
module.exports.leerOni = leerOni;
module.exports.clasificar = clasificar;

// Pronóstico de MET Norway (Instituto Meteorológico de Noruega, app Yr). Gratuito y sin clave.
// Vercel ejecuta solo este archivo como /api/metno?lat=..&lon=.. (no hay que configurar nada).
// Se pide desde el servidor porque MET Norway exige identificar la aplicación, cosa que el navegador no permite.
// Devuelve los valores diarios en hora argentina: { dias: { 'AAAA-MM-DD': { tmax, tmin, lluvia, viento } } }

const DESFASE_AR = -3; // Argentina no tiene horario de verano

function fechaLocal(iso) {
  const d = new Date(Date.parse(iso) + DESFASE_AR * 3600e3);
  return d.toISOString().slice(0, 10);
}

module.exports = async function (req, res) {
  const lat = Number(req.query.lat), lon = Number(req.query.lon);
  if (!isFinite(lat) || !isFinite(lon)) return res.status(400).json({ error: 'Faltan lat y lon' });
  try {
    const host = req.headers.host || 'vercel.app';
    const url = 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=' + lat.toFixed(3) + '&lon=' + lon.toFixed(3);
    const r = await fetch(url, { headers: { 'User-Agent': 'pronosticos-morero/1.0 (' + host + ')', Accept: 'application/json' } });
    if (!r.ok) throw new Error('MET Norway respondió ' + r.status);
    const j = await r.json();
    const serie = (j.properties && j.properties.timeseries) || [];
    const dias = {};
    serie.forEach(function (p) {
      const f = fechaLocal(p.time), dat = p.data || {};
      const ins = (dat.instant && dat.instant.details) || {};
      const d = dias[f] || (dias[f] = { tmax: -99, tmin: 99, lluvia: 0, viento: 0, n: 0 });
      if (ins.air_temperature != null) { d.tmax = Math.max(d.tmax, ins.air_temperature); d.tmin = Math.min(d.tmin, ins.air_temperature); d.n++; }
      if (ins.wind_speed != null) d.viento = Math.max(d.viento, ins.wind_speed * 3.6);
      // Los primeros días vienen hora por hora (next_1_hours) y después cada 6 horas (next_6_hours): no se suman dos veces.
      if (dat.next_1_hours) d.lluvia += dat.next_1_hours.details.precipitation_amount || 0;
      else if (dat.next_6_hours) {
        const d6 = dat.next_6_hours.details || {};
        d.lluvia += d6.precipitation_amount || 0;
        if (d6.air_temperature_max != null) d.tmax = Math.max(d.tmax, d6.air_temperature_max);
        if (d6.air_temperature_min != null) d.tmin = Math.min(d.tmin, d6.air_temperature_min);
      }
    });
    const salida = {};
    Object.keys(dias).forEach(function (f) {
      const d = dias[f];
      if (d.n < 3) return;   // día con muy pocos datos (el último, cortado)
      salida[f] = { tmax: Math.round(d.tmax * 10) / 10, tmin: Math.round(d.tmin * 10) / 10, lluvia: Math.round(d.lluvia * 10) / 10, viento: Math.round(d.viento) };
    });
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    res.status(200).json({ fuente: 'MET Norway', actualizado: j.properties && j.properties.meta && j.properties.meta.updated_at, dias: salida });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
};

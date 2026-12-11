// Alertas vigentes del SMN para un lugar (canal oficial CAP del SMN, licencia CC BY 4.0, sin clave).
// Vercel ejecuta solo este archivo como /api/alertas?lat=..&lon=..&nombre=.. (no hay que configurar nada).
// Devuelve { alertas: [ { evento, titulo, descripcion, nivel, desde, hasta, zona } ] } solo con las que tocan ese lugar.

const FEED = 'https://ssl.smn.gob.ar/CAP/AR.php';
const CABECERAS = { 'User-Agent': 'Mozilla/5.0 (compatible; pronosticos-morero/1.0)' };

function texto(xml, etiqueta) {
  const m = xml.match(new RegExp('<(?:\\w+:)?' + etiqueta + '[^>]*>([\\s\\S]*?)</(?:\\w+:)?' + etiqueta + '>', 'i'));
  return m ? limpiar(m[1]) : '';
}
function todos(xml, etiqueta) {
  const re = new RegExp('<(?:\\w+:)?' + etiqueta + '[^>]*>([\\s\\S]*?)</(?:\\w+:)?' + etiqueta + '>', 'gi');
  const out = []; let m;
  while ((m = re.exec(xml))) out.push(m[1]);
  return out;
}
function limpiar(t) {
  return t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}
function normal(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }

// CAP: polígono "lat,lon lat,lon ...". Punto dentro del polígono (ray casting).
function dentro(lat, lon, poligono) {
  const p = poligono.trim().split(/\s+/).map(function (x) { const a = x.split(','); return [Number(a[0]), Number(a[1])]; }).filter(function (a) { return isFinite(a[0]) && isFinite(a[1]); });
  let adentro = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const yi = p[i][0], xi = p[i][1], yj = p[j][0], xj = p[j][1];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) adentro = !adentro;
  }
  return adentro;
}

function leerCap(xml, lat, lon, nombre) {
  const res = [];
  todos(xml, 'info').forEach(function (info) {
    const zonas = todos(info, 'area');
    let toca = false, zona = '';
    zonas.forEach(function (a) {
      const desc = texto(a, 'areaDesc');
      const polis = todos(a, 'polygon');
      const porPoligono = polis.some(function (p) { return dentro(lat, lon, limpiar(p)); });
      const porNombre = !polis.length && nombre && normal(desc).indexOf(normal(nombre)) >= 0;
      if (porPoligono || porNombre) { toca = true; zona = zona || desc; }
    });
    if (!toca) return;
    const hasta = texto(info, 'expires');
    if (hasta && Date.parse(hasta) < Date.now()) return;
    res.push({
      evento: texto(info, 'event'), titulo: texto(info, 'headline'), descripcion: texto(info, 'description'),
      instruccion: texto(info, 'instruction'), nivel: texto(info, 'severity'),
      desde: texto(info, 'onset') || texto(info, 'effective'), hasta: hasta, zona: zona
    });
  });
  return res;
}

module.exports = async function (req, res) {
  const lat = Number(req.query.lat), lon = Number(req.query.lon), nombre = String(req.query.nombre || '').split('(')[0].trim();
  if (!isFinite(lat) || !isFinite(lon)) return res.status(400).json({ error: 'Faltan lat y lon' });
  try {
    const r = await fetch(FEED, { headers: CABECERAS });
    if (!r.ok) throw new Error('SMN respondió ' + r.status);
    const rss = await r.text();
    const links = todos(rss, 'item').map(function (it) { return texto(it, 'link'); }).filter(Boolean).slice(0, 40);
    const caps = await Promise.all(links.map(function (u) {
      return fetch(u, { headers: CABECERAS }).then(function (x) { return x.ok ? x.text() : ''; }).catch(function () { return ''; });
    }));
    const vistas = {}, alertas = [];
    caps.forEach(function (xml) {
      if (!xml) return;
      if (/<msgType>\s*Cancel/i.test(xml)) return;
      leerCap(xml, lat, lon, nombre).forEach(function (a) {
        const k = a.evento + '|' + a.desde + '|' + a.hasta;
        if (!vistas[k]) { vistas[k] = 1; alertas.push(a); }
      });
    });
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=600');
    res.status(200).json({ fuente: 'SMN', revisado: new Date().toISOString(), alertas: alertas });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
};

module.exports.leerCap = leerCap;

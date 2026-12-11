// Datos abiertos del SMN (Servicio Meteorológico Nacional), sin clave.
// Vercel ejecuta solo este archivo como /api/smn?lat=..&lon=.. (no hay que configurar nada).
// Se lee desde el servidor porque el sitio del SMN no deja que otra página lea sus archivos.
// Devuelve:
//  - estacion: la estación del SMN más cercana que tiene datos (nombre, distancia en km)
//  - medido: máxima y mínima medidas en esa estación en los últimos días (observaciones hora por hora)
//  - pronostico: el pronóstico a 5 días del SMN para esa estación, si el SMN lo publicó (a veces viene vacío)

const zlib = require('zlib');
const BASE = 'https://ssl.smn.gob.ar/dpd/';
const CABECERAS = { 'User-Agent': 'Mozilla/5.0 (compatible; pronosticos-morero/1.0)' };
const MESES = { ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12 };

async function bajar(url) {
  const r = await fetch(url, { headers: CABECERAS });
  if (!r.ok) throw new Error('SMN respondió ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}

// Descomprime el primer archivo de un .zip (sin librerías).
function unzip(buf) {
  if (buf.readUInt32LE(0) !== 0x04034b50) return buf;           // no es zip: ya es texto
  let fin = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error('zip dañado');
  const cd = buf.readUInt32LE(fin + 16);
  const metodo = buf.readUInt16LE(cd + 10), tam = buf.readUInt32LE(cd + 20), local = buf.readUInt32LE(cd + 42);
  const ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
  const datos = buf.subarray(ini, ini + tam);
  return metodo === 8 ? zlib.inflateRawSync(datos) : datos;
}

function normal(t) { return String(t || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }

function distanciaKm(a, b, c, d) {
  const R = 6371, rad = Math.PI / 180;
  const x = Math.sin((c - a) * rad / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin((d - b) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// estaciones_smn.txt: NOMBRE (31 caracteres), PROVINCIA, latitud y longitud en grados y minutos, altura, número.
function leerEstaciones(texto) {
  const lista = [];
  texto.split(/\r?\n/).forEach(function (l) {
    const m = l.slice(31).match(/(-?\d+)\s+(\d+)\s+(-?\d+)\s+(\d+)\s+(-?\d+)\s+(\d{5})/);
    if (!m) return;
    const lat = Number(m[1]) + (m[1].startsWith('-') ? -1 : 1) * Number(m[2]) / 60;
    const lon = Number(m[3]) + (m[3].startsWith('-') ? -1 : 1) * Number(m[4]) / 60;
    lista.push({ nombre: l.slice(0, 31).trim(), provincia: l.slice(31, 68).trim(), lat: lat, lon: lon });
  });
  return lista;
}

function fechaAR(diasAtras) {
  const d = new Date(Date.now() - 3 * 3600e3 - diasAtras * 864e5);
  return d.toISOString().slice(0, 10);
}

// datohorarioAAAAMMDD.txt: FECHA HORA TEMP HUM PNM DD FF NOMBRE (hora oficial argentina)
function leerHorario(texto, nombres) {
  const dias = {};
  texto.split(/\r?\n/).forEach(function (l) {
    const m = l.match(/^\s*(\d{2})(\d{2})(\d{4})\s+(\d{1,2})\s+(-?\d+(?:\.\d+)?)\s+(\d+)?\s+(\d+(?:\.\d+)?)?\s+(\d+)?\s+(\d+)?\s+(.+?)\s*$/);
    if (!m) return;
    const nom = normal(m[10]);
    if (!nombres.has(nom)) return;
    const f = m[3] + '-' + m[2] + '-' + m[1], t = Number(m[5]);
    const d = dias[nom] || (dias[nom] = {});
    const o = d[f] || (d[f] = { tmax: -99, tmin: 99, viento: 0, n: 0, tarde: false, madrugada: false });
    const h = Number(m[4]);
    o.tmax = Math.max(o.tmax, t); o.tmin = Math.min(o.tmin, t); o.n++;
    if (h >= 14 && h <= 17) o.tarde = true;
    if (h >= 4 && h <= 7) o.madrugada = true;
    if (m[9] != null) o.viento = Math.max(o.viento, Number(m[9]));
  });
  return dias;
}

// pronostico_5dias.txt: bloques con el nombre de la estación y renglones "DD/MES/AAAA HHHs. TEMP DIR | VEL PRECIP".
function leerPronostico(texto, nombre) {
  const buscado = normal(nombre).split(' ')[0];
  let actual = null;
  const filas = [];
  texto.split(/\r?\n/).forEach(function (l) {
    const m = l.match(/(\d{1,2})\/([A-Za-z]{3})\/(\d{4})\s+(\d{1,2})\s*Hs\.?\s+(-?\d+(?:[.,]\d+)?)\s+(\d+)\s*\|\s*(\d+)\s+(\d+(?:[.,]\d+)?)/);
    if (m) { if (actual) filas.push({ est: actual, m: m }); return; }
    const t = l.trim();
    if (t && /^[A-ZÑÁÉÍÓÚ0-9_ .()-]+$/i.test(t) && !/FECHA|TEMPERATURA|=|\(/.test(t)) actual = normal(t.replace(/_/g, ' '));
  });
  const dias = {};
  filas.forEach(function (x) {
    if (x.est.split(' ')[0] !== buscado && !normal(nombre).startsWith(x.est)) return;
    const m = x.m, mes = MESES[m[2].toUpperCase()];
    if (!mes) return;
    const f = m[3] + '-' + String(mes).padStart(2, '0') + '-' + m[1].padStart(2, '0');
    const d = dias[f] || (dias[f] = { tmax: -99, tmin: 99, lluvia: 0, viento: 0 });
    const t = Number(m[5].replace(',', '.'));
    d.tmax = Math.max(d.tmax, t); d.tmin = Math.min(d.tmin, t);
    d.viento = Math.max(d.viento, Number(m[7])); d.lluvia += Number(m[8].replace(',', '.'));
  });
  Object.keys(dias).forEach(function (f) { dias[f].lluvia = Math.round(dias[f].lluvia * 10) / 10; });
  return Object.keys(dias).length ? dias : null;
}

module.exports = async function (req, res) {
  const lat = Number(req.query.lat), lon = Number(req.query.lon);
  if (!isFinite(lat) || !isFinite(lon)) return res.status(400).json({ error: 'Faltan lat y lon' });
  try {
    const estaciones = leerEstaciones(unzip(await bajar(BASE + 'zipopendata.php?dato=estaciones')).toString('latin1'));
    estaciones.forEach(function (e) { e.km = distanciaKm(lat, lon, e.lat, e.lon); });
    const cercanas = estaciones.filter(function (e) { return e.km <= 150; }).sort(function (a, b) { return a.km - b.km; });
    const nombres = new Set(cercanas.map(function (e) { return normal(e.nombre); }));

    // Observaciones de los últimos 8 días (el archivo de hoy aparece recién al día siguiente).
    const fechas = []; for (let i = 0; i <= 8; i++) fechas.push(fechaAR(i));
    const textos = await Promise.all(fechas.map(function (f) {
      return bajar(BASE + 'descarga_opendata.php?file=observaciones/datohorario' + f.replace(/-/g, '') + '.txt').then(function (b) { return b.toString('latin1'); }).catch(function () { return ''; });
    }));
    const obs = {};
    textos.forEach(function (t) {
      const d = leerHorario(t, nombres);
      Object.keys(d).forEach(function (n) { obs[n] = Object.assign(obs[n] || {}, d[n]); });
    });
    const est = cercanas.find(function (e) { return obs[normal(e.nombre)]; }) || cercanas[0] || null;
    const medido = {};
    if (est && obs[normal(est.nombre)]) {
      const o = obs[normal(est.nombre)];
      // Algunas estaciones informan solo de día: la máxima vale si hubo dato a la tarde y la mínima si hubo de madrugada.
      Object.keys(o).forEach(function (f) {
        const x = o[f], v = {};
        if (x.tarde) v.tmax = x.tmax;
        if (x.madrugada) v.tmin = x.tmin;
        if (x.n >= 4) v.viento = x.viento;
        if (Object.keys(v).length) medido[f] = v;
      });
    }

    let pronostico = null, avisoPron = '';
    if (est) {
      try {
        const txt = unzip(await bajar(BASE + 'zipopendata.php?dato=pron5d')).toString('latin1');
        if (!txt.trim()) avisoPron = 'El SMN no publicó hoy su pronóstico a 5 días.';
        else { pronostico = leerPronostico(txt, est.nombre); if (!pronostico) avisoPron = 'El pronóstico del SMN no trae esta estación.'; }
      } catch (e) { avisoPron = 'No se pudo leer el pronóstico del SMN.'; }
    }
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=7200');
    res.status(200).json({
      fuente: 'SMN',
      estacion: est ? { nombre: est.nombre, provincia: est.provincia, km: Math.round(est.km) } : null,
      medido: medido, pronostico: pronostico, avisoPronostico: avisoPron
    });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
};

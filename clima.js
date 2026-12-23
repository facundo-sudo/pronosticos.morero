/* Pronóstico del clima — MORERO Semillas y Cereales S.A.
 * Página estática: lee los modelos meteorológicos de Open-Meteo (gratuito, sin clave),
 * los compara con las páginas que carga el usuario, arma un consenso y un informe escrito,
 * gráficos, PDF y Excel. Los datos propios se guardan en el navegador con claves "clima.*"
 * (nube.js las copia a Supabase si el usuario entró a la nube).
 */
(function () {
  'use strict';

  var TZ = 'America/Argentina/Buenos_Aires';
  var DIAS = 15;                     // hoy + 14
  var K = {
    config: 'clima.config', manual: 'clima.manual', registros: 'clima.registros',
    archivo: 'clima.archivo', informes: 'clima.informes', normales: 'clima.normales'
  };
  var BORDO = '#8F131C', GRIS = '#5B5B5F', LLUVIA = '#2f6fb0';
  var LUGAR_INICIAL = { nombre: 'Tres Lomas (Buenos Aires)', lat: -36.457, lon: -62.862 };

  // Modelos que se leen solos. peso: cuánto cuentan en el consenso (ECMWF es el de mejor desempeño mundial).
  var MODELOS = [
    { id: 'ecmwf_ifs025', nombre: 'ECMWF', origen: 'Centro Europeo', peso: 1.3, desc: 'El modelo global con mejores resultados en el mundo. Hasta 15 días.' },
    { id: 'gfs_seamless', nombre: 'GFS', origen: 'NOAA, Estados Unidos', peso: 1.0, desc: 'El más usado en Argentina (lo muestran muchas apps). Hasta 16 días.' },
    { id: 'icon_seamless', nombre: 'ICON', origen: 'Servicio Alemán (DWD)', peso: 1.0, desc: 'Muy bueno a corto plazo. Hasta 7 días.' },
    { id: 'ukmo_seamless', nombre: 'UKMO', origen: 'Met Office, Reino Unido', peso: 1.1, desc: 'Muy bueno a corto y mediano plazo. Hasta 7 días.' },
    { id: 'gem_seamless', nombre: 'GEM', origen: 'Canadá', peso: 0.9, desc: 'Bueno; a veces exagera las lluvias. Hasta 10 días.' },
    { id: 'meteofrance_seamless', nombre: 'ARPEGE', origen: 'Météo-France', peso: 0.9, desc: 'Corto plazo. Hasta 4 días.' },
    { id: 'jma_seamless', nombre: 'JMA', origen: 'Japón', peso: 0.8, desc: 'Sirve para comparar. Hasta 11 días.' }
  ];
  var PESO_CONFIANZA = { alta: 1.0, media: 0.6, baja: 0.3 };

  var SUGERIDAS = [
    { nombre: 'SMN (Servicio Meteorológico Nacional)', url: 'https://www.smn.gob.ar/', confianza: 'alta', nota: 'Oficial. Pronóstico a 7 días por localidad y, sobre todo, alertas y avisos de tormentas. Siempre mirar sus alertas.' },
    { nombre: 'Meteoblue', url: 'https://www.meteoblue.com/es/tiempo/semana', confianza: 'alta', nota: 'Combina muchos modelos y dice qué tan previsible es cada día. Muy confiable para cargar.' },
    { nombre: 'Windy', url: 'https://www.windy.com/', confianza: 'alta', nota: 'Mapas para ver llegar frentes y tormentas. Muestra ECMWF, GFS e ICON, que esta página ya lee sola: no hace falta cargar sus números.' },
    { nombre: 'Bolsa de Cereales de Buenos Aires — Perspectiva agroclimática', url: 'https://www.bolsadecereales.com/', confianza: 'alta', nota: 'Informe semanal de climatólogos para la región pampeana. Ideal para la tendencia; no trae números día por día.' },
    { nombre: 'Bolsa de Comercio de Rosario — GEA', url: 'https://www.bcr.com.ar/es/mercados/gea', confianza: 'alta', nota: 'Clima y estado de los cultivos. Para la tendencia y el contexto.' },
    { nombre: 'INTA — SIGA (estaciones meteorológicas)', url: 'https://siga.inta.gob.ar/', confianza: 'alta', nota: 'Datos medidos en estaciones. No es un pronóstico: sirve para controlar lo que llovió de verdad.' },
    { nombre: 'Meteored (tiempo.com)', url: 'https://www.meteored.com.ar/', confianza: 'media', nota: 'Usa el modelo europeo y lo presenta bien, pero redondea y no dice cuánto dudan los modelos.' },
    { nombre: 'The Weather Channel (weather.com)', url: 'https://weather.com/es-AR', confianza: 'media', nota: 'Modelo propio de IBM, bueno a 3-5 días. Lo demás, solo como referencia.' },
    { nombre: 'AccuWeather', url: 'https://www.accuweather.com/es/ar/argentina-weather', confianza: 'media', nota: 'Aceptable hasta 5 días. Su pronóstico a 45 o 90 días día por día NO es confiable: nadie puede pronosticar un día puntual a más de 15 días.' },
    { nombre: 'Apps del celular sin fuente o pronósticos día por día a más de 15 días', url: '', confianza: 'baja', nota: 'No recomendados: no dicen de qué modelo salen o prometen una precisión que no existe.' }
  ];

  // ---------------------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------------------
  var $ = function (id) { return document.getElementById(id); };
  function leer(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function escribir(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('No se pudo guardar: el navegador no tiene más lugar. Borrá informes viejos.'); return false; }
  }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v, dec) {
    if (v == null || isNaN(v)) return '—';
    return Number(v).toLocaleString('es-AR', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  }
  function r1(v) { return v == null || isNaN(v) ? null : Math.round(v * 10) / 10; }
  function pct(p) { return p == null ? '—' : Math.round(p * 100) + '%'; }
  function suma(a) { return a.reduce(function (t, v) { return t + (v || 0); }, 0); }
  function prom(a) { var b = a.filter(function (v) { return v != null && !isNaN(v); }); return b.length ? suma(b) / b.length : null; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function hoyISO() { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  function horaActual() { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(new Date())) % 24; }
  function aFecha(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)); }
  function sumarDias(iso, n) { var d = aFecha(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diaCorto(iso) { var d = aFecha(iso); return d.toLocaleDateString('es-AR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '') + ' ' + d.getUTCDate(); }
  function diaLargo(iso) { var d = aFecha(iso); return d.toLocaleDateString('es-AR', { weekday: 'long', timeZone: 'UTC' }) + ' ' + d.getUTCDate(); }
  function fechaTxt(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function unirY(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]; }
  function cap(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  function ahoraTxt() { return new Date().toLocaleString('es-AR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }

  var toastTimer;
  function toast(t) {
    var el = $('toast');
    el.textContent = t; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.hidden = true; }, 3500);
  }

  // ---------------------------------------------------------------------------
  // Configuración guardada
  // ---------------------------------------------------------------------------
  var cfg = leer(K.config, null) || {};
  if (!cfg.lugares || !cfg.lugares.length) cfg.lugares = [LUGAR_INICIAL];
  if (cfg.lugarIdx == null || !cfg.lugares[cfg.lugarIdx]) cfg.lugarIdx = 0;
  if (!cfg.paginas) cfg.paginas = [];
  if (!cfg.modelos) cfg.modelos = {};
  function guardarCfg() { escribir(K.config, cfg); }
  function lugar() { return cfg.lugares[cfg.lugarIdx]; }
  function claveLugar(l) { l = l || lugar(); return l.lat.toFixed(2) + ',' + l.lon.toFixed(2); }
  function modeloActivo(id) { return cfg.modelos[id] !== false; }

  // ---------------------------------------------------------------------------
  // Lectura de datos (Open-Meteo)
  // ---------------------------------------------------------------------------
  function getJSON(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('error ' + r.status + (t ? ': ' + t.slice(0, 120) : '')); });
      return r.json();
    });
  }
  function qs(o) { return Object.keys(o).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&'); }
  // En respuestas de un solo modelo la variable viene sin sufijo; por las dudas se acepta también con sufijo.
  function col(obj, nombre, modelo) {
    if (!obj) return null;
    if (obj[nombre]) return obj[nombre];
    if (modelo && obj[nombre + '_' + modelo]) return obj[nombre + '_' + modelo];
    var k = Object.keys(obj).filter(function (x) { return x.indexOf(nombre + '_') === 0 && !/member/.test(x); })[0];
    return k ? obj[k] : null;
  }

  function pedirBase(l) {
    return getJSON('https://api.open-meteo.com/v1/forecast?' + qs({
      latitude: l.lat, longitude: l.lon, timezone: TZ, past_days: 31, forecast_days: 16,
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration,weather_code,cloud_cover_mean,wind_direction_10m_dominant',
      hourly: 'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,precipitation,precipitation_probability'
    }));
  }
  function pedirModelo(l, m) {
    return getJSON('https://api.open-meteo.com/v1/forecast?' + qs({
      latitude: l.lat, longitude: l.lon, timezone: TZ, forecast_days: 16, models: m.id,
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max'
    })).then(function (j) {
      var d = j.daily || {}, t = d.time || [];
      var tx = col(d, 'temperature_2m_max', m.id) || [], tn = col(d, 'temperature_2m_min', m.id) || [];
      var ll = col(d, 'precipitation_sum', m.id) || [], rf = col(d, 'wind_gusts_10m_max', m.id) || [];
      var porFecha = {};
      t.forEach(function (f, i) {
        if (tx[i] == null && tn[i] == null && ll[i] == null) return;
        porFecha[f] = { tmax: tx[i], tmin: tn[i], lluvia: ll[i], rafaga: rf[i] };
      });
      return porFecha;
    });
  }
  // Ensambles (51 corridas del ECMWF y 31 del GFS): dan la probabilidad de lluvia y el rango posible.
  function pedirEnsamble(l, modelo) {
    return getJSON('https://ensemble-api.open-meteo.com/v1/ensemble?' + qs({
      latitude: l.lat, longitude: l.lon, timezone: TZ, forecast_days: 15, models: modelo,
      hourly: 'precipitation,temperature_2m'
    })).then(function (j) {
      var h = j.hourly || {}, t = h.time || [], res = {};
      Object.keys(h).forEach(function (k) {
        var tipo = /^precipitation/.test(k) ? 'lluvia' : /^temperature_2m/.test(k) ? 'temp' : null;
        if (!tipo) return;
        var arr = h[k], dia = {};
        t.forEach(function (ts, i) {
          var f = ts.slice(0, 10), v = arr[i];
          if (v == null) return;
          var o = dia[f] || (dia[f] = { s: 0, mn: Infinity, mx: -Infinity, n: 0 });
          o.s += v; o.mn = Math.min(o.mn, v); o.mx = Math.max(o.mx, v); o.n++;
        });
        Object.keys(dia).forEach(function (f) {
          if (dia[f].n < 20) return;           // días incompletos
          var r = res[f] || (res[f] = { lluvia: [], tmin: [], tmax: [] });
          if (tipo === 'lluvia') r.lluvia.push(dia[f].s);
          else { r.tmin.push(dia[f].mn); r.tmax.push(dia[f].mx); }
        });
      });
      return res;
    });
  }
  // Normales 1991-2020 (reanálisis ERA5), por día del año con ventana de ±7 días. Se guardan para no bajarlas cada vez.
  function pedirNormales(l) {
    var cache = leer(K.normales, {}), k = claveLugar(l);
    if (cache[k] && cache[k].v === 1) return Promise.resolve(cache[k].dias);
    return getJSON('https://archive-api.open-meteo.com/v1/archive?' + qs({
      latitude: l.lat, longitude: l.lon, timezone: TZ, start_date: '1991-01-01', end_date: '2020-12-31',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum'
    })).then(function (j) {
      var d = j.daily || {}, t = d.time || [], acc = {};
      t.forEach(function (f, i) {
        var md = f.slice(5);
        var a = acc[md] || (acc[md] = [0, 0, 0, 0]);
        if (d.temperature_2m_max[i] == null) return;
        a[0] += d.temperature_2m_max[i]; a[1] += d.temperature_2m_min[i]; a[2] += d.precipitation_sum[i] || 0; a[3]++;
      });
      var claves = [];
      for (var m = 1; m <= 12; m++) for (var dd = 1; dd <= 31; dd++) {
        var md2 = String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
        if (acc[md2]) claves.push(md2);
      }
      var dias = {};
      claves.forEach(function (md, i) {
        var s = [0, 0, 0, 0];
        for (var w = -7; w <= 7; w++) {
          var a = acc[claves[(i + w + claves.length) % claves.length]];
          s[0] += a[0]; s[1] += a[1]; s[2] += a[2]; s[3] += a[3];
        }
        dias[md] = [r1(s[0] / s[3]), r1(s[1] / s[3]), Math.round(s[2] / s[3] * 100) / 100];
      });
      var claveLista = Object.keys(cache);
      if (claveLista.length >= 4) delete cache[claveLista[0]];
      cache[k] = { v: 1, dias: dias };
      escribir(K.normales, cache);
      return dias;
    });
  }

  var datos = null;      // lo último que se leyó
  var R = null;          // resultado del análisis (lo que se muestra y va al PDF)
  var cargando = false;

  function cargar() {
    if (cargando) return;
    cargando = true;
    var l = lugar();
    var est = $('estado-carga');
    est.className = 'estado';
    est.textContent = 'Leyendo los pronósticos para ' + l.nombre + '…';
    $('btn-actualizar').disabled = true;
    var nada = function () { return null; };
    var activos = MODELOS.filter(function (m) { return modeloActivo(m.id); });
    Promise.all([
      pedirBase(l),
      Promise.all(activos.map(function (m) { return pedirModelo(l, m).catch(nada); })),
      Promise.all([pedirEnsamble(l, 'ecmwf_ifs025').catch(nada), pedirEnsamble(l, 'gfs025').catch(nada)]),
      pedirNormales(l).catch(nada)
    ]).then(function (res) {
      var modelos = {};
      activos.forEach(function (m, i) { if (res[1][i] && Object.keys(res[1][i]).length) modelos[m.id] = res[1][i]; });
      var ens = {};
      res[2].forEach(function (e) {
        if (!e) return;
        Object.keys(e).forEach(function (f) {
          var o = ens[f] || (ens[f] = { lluvia: [], tmin: [], tmax: [] });
          o.lluvia = o.lluvia.concat(e[f].lluvia); o.tmin = o.tmin.concat(e[f].tmin); o.tmax = o.tmax.concat(e[f].tmax);
        });
      });
      datos = { lugar: l, base: res[0], modelos: modelos, ens: ens, normales: res[3], hoy: hoyISO(), leido: ahoraTxt() };
      guardarFoto();
      analizarYMostrar();
      var nm = Object.keys(modelos).length;
      est.innerHTML = 'Actualizado: <strong>' + esc(datos.leido) + '</strong> · ' + nm + ' modelo' + (nm === 1 ? '' : 's') +
        (Object.keys(ens).length ? ' + ensambles (' + ((ens[datos.hoy] || ens[Object.keys(ens)[0]]).lluvia.length) + ' corridas)' : '') +
        (paginasConDatos().length ? ' + ' + paginasConDatos().length + ' página(s) cargada(s)' : '') + '.';
    }).catch(function (e) {
      est.className = 'estado error';
      est.textContent = 'No se pudieron leer los pronósticos (' + e.message + '). Revisá la conexión a internet y tocá «Actualizar pronóstico».';
      if (!datos) $('informe-texto').innerHTML = '<p class="ayuda">Sin datos todavía.</p>';
    }).then(function () { cargando = false; $('btn-actualizar').disabled = false; });
  }

  // ---------------------------------------------------------------------------
  // Páginas cargadas a mano, registros de lluvia y archivo para medir aciertos
  // ---------------------------------------------------------------------------
  function manualLugar() { var m = leer(K.manual, {}); return m[claveLugar()] || {}; }
  function guardarManualLugar(v) { var m = leer(K.manual, {}); m[claveLugar()] = v; escribir(K.manual, m); }
  function paginasConDatos() {
    var man = manualLugar(), hoy = hoyISO();
    return cfg.paginas.filter(function (p) {
      return p.activa !== false && man[p.id] && Object.keys(man[p.id]).some(function (f) { return f >= hoy; });
    });
  }
  function registrosLugar() { var r = leer(K.registros, {}); return r[claveLugar()] || {}; }
  function guardarRegistrosLugar(v) { var r = leer(K.registros, {}); r[claveLugar()] = v; escribir(K.registros, r); }

  // Una "foto" por día de lo que dijo cada modelo para los 7 días siguientes.
  function guardarFoto() {
    var arch = leer(K.archivo, {}), k = claveLugar(datos.lugar), lista = arch[k] || [];
    if (lista.some(function (f) { return f.e === datos.hoy; })) return;
    var foto = { e: datos.hoy, m: {} };
    Object.keys(datos.modelos).forEach(function (id) {
      var o = {};
      for (var i = 1; i <= 7; i++) {
        var f = sumarDias(datos.hoy, i), v = datos.modelos[id][f];
        if (v) o[f] = [r1(v.tmax), r1(v.tmin), r1(v.lluvia)];
      }
      foto.m[id] = o;
    });
    lista.push(foto);
    while (lista.length > 60) lista.shift();
    arch[k] = lista;
    escribir(K.archivo, arch);
  }

  // Lo que pasó: estimación del modelo para días pasados, reemplazada por el pluviómetro si se cargó.
  function observado() {
    if (!datos) return {};
    var obs = {}, d = (datos && datos.base && datos.base.daily) || {}, t = d.time || [];
    t.forEach(function (f, i) {
      if (f >= datos.hoy) return;
      obs[f] = { tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i], lluvia: d.precipitation_sum[i], medida: false };
    });
    var reg = registrosLugar();
    Object.keys(reg).forEach(function (f) {
      if (f >= datos.hoy) return;
      var o = obs[f] || (obs[f] = { tmax: null, tmin: null });
      o.lluvia = reg[f]; o.medida = true;
    });
    return obs;
  }

  function aciertos() {
    var arch = (leer(K.archivo, {})[claveLugar()] || []), obs = observado(), res = {};
    arch.forEach(function (foto) {
      Object.keys(foto.m).forEach(function (id) {
        Object.keys(foto.m[id]).forEach(function (f) {
          var o = obs[f], p = foto.m[id][f];
          if (!o) return;
          var a = res[id] || (res[id] = { n: 0, eTx: [], eTn: [], eLl: [], hit: [], dias: {} });
          a.dias[f] = 1;
          if (o.tmax != null && p[0] != null) a.eTx.push(Math.abs(p[0] - o.tmax));
          if (o.tmin != null && p[1] != null) a.eTn.push(Math.abs(p[1] - o.tmin));
          if (o.lluvia != null && p[2] != null) { a.eLl.push(Math.abs(p[2] - o.lluvia)); a.hit.push((p[2] >= 1) === (o.lluvia >= 1) ? 1 : 0); }
        });
      });
    });
    Object.keys(res).forEach(function (id) {
      var a = res[id];
      a.n = Object.keys(a.dias).length;
      a.maeTx = prom(a.eTx); a.maeTn = prom(a.eTn); a.maeLl = prom(a.eLl); a.acierto = prom(a.hit);
    });
    // Factor de peso según aciertos (solo con 7 días o más comparados).
    var validos = Object.keys(res).filter(function (id) { return res[id].n >= 7 && res[id].maeTx != null; });
    if (validos.length >= 2) {
      var mT = prom(validos.map(function (id) { return (res[id].maeTx + (res[id].maeTn || res[id].maeTx)) / 2; }));
      var mL = prom(validos.map(function (id) { return res[id].maeLl || 0; }));
      validos.forEach(function (id) {
        var a = res[id];
        var rel = 0.5 * ((a.maeTx + (a.maeTn || a.maeTx)) / 2) / (mT || 1) + 0.5 * ((a.maeLl || 0) + 1) / (mL + 1);
        a.factor = clamp(1 / rel, 0.6, 1.6);
      });
    }
    return res;
  }

  // ---------------------------------------------------------------------------
  // Análisis: consenso, confianza, avisos, comparación, pulverización, texto
  // ---------------------------------------------------------------------------
  function wmean(pares) {
    var sw = 0, s = 0;
    pares.forEach(function (p) { if (p[0] != null && !isNaN(p[0])) { s += p[0] * p[1]; sw += p[1]; } });
    return sw ? s / sw : null;
  }
  function wmedian(pares) {
    var a = pares.filter(function (p) { return p[0] != null && !isNaN(p[0]); }).sort(function (x, y) { return x[0] - y[0]; });
    if (!a.length) return null;
    var tot = suma(a.map(function (p) { return p[1]; })), acc = 0;
    for (var i = 0; i < a.length; i++) { acc += a[i][1]; if (acc >= tot / 2) return a[i][0]; }
    return a[a.length - 1][0];
  }
  function percentil(arr, p) {
    if (!arr || !arr.length) return null;
    var a = arr.slice().sort(function (x, y) { return x - y; }), i = (a.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return a[lo] + (a[hi] - a[lo]) * (i - lo);
  }
  function valorDiario(nombre, f) {
    var d = datos.base.daily || {}, i = (d.time || []).indexOf(f);
    return i < 0 || !d[nombre] ? null : d[nombre][i];
  }
  function normalDe(f) { return datos.normales ? datos.normales[f.slice(5)] || datos.normales[f.slice(5) === '02-29' ? '02-28' : ''] : null; }

  function deltaT(t, hr) {
    var tw = t * Math.atan(0.151977 * Math.sqrt(hr + 8.313659)) + Math.atan(t + hr) - Math.atan(hr - 1.676331) +
      0.00391838 * Math.pow(hr, 1.5) * Math.atan(0.023101 * hr) - 4.686035;
    return t - tw;
  }

  function analizar() {
    var hoy = datos.hoy, ac = aciertos();
    var fechas = []; for (var i = 0; i < DIAS; i++) fechas.push(sumarDias(hoy, i));
    var man = manualLugar();

    // Fuentes con su peso
    var fuentes = [];
    MODELOS.forEach(function (m) {
      if (!datos.modelos[m.id]) return;
      var fac = ac[m.id] && ac[m.id].factor ? ac[m.id].factor : 1;
      fuentes.push({ id: m.id, nombre: m.nombre, origen: m.origen, tipo: 'modelo', peso: Math.round(m.peso * fac * 100) / 100, valores: datos.modelos[m.id] });
    });
    paginasConDatos().forEach(function (p) {
      fuentes.push({ id: p.id, nombre: p.nombre, origen: 'Página cargada (' + p.confianza + ')', tipo: 'pagina', peso: PESO_CONFIANZA[p.confianza] || 0.6, valores: man[p.id], url: p.url });
    });

    var dias = fechas.map(function (f, i) {
      var vals = fuentes.map(function (s) { return { s: s, v: s.valores[f] }; }).filter(function (x) { return x.v; });
      var par = function (campo) { return vals.map(function (x) { return [x.v[campo], x.s.peso]; }).filter(function (p) { return p[0] != null && p[0] !== ''; }).map(function (p) { return [Number(p[0]), p[1]]; }); };
      var pTx = par('tmax'), pTn = par('tmin'), pLl = par('lluvia'), pRf = par('rafaga');
      var e = datos.ens[f];
      var tmax = wmean(pTx), tmin = wmean(pTn), lluvia = wmedian(pLl);
      var probF = pLl.length ? suma(pLl.filter(function (p) { return p[0] >= 1; }).map(function (p) { return p[1]; })) / suma(pLl.map(function (p) { return p[1]; })) : null;
      // Probabilidad que da la página (si la cargó el usuario) también suma.
      var probPag = vals.filter(function (x) { return x.v.prob != null && x.v.prob !== ''; }).map(function (x) { return [Number(x.v.prob) / 100, x.s.peso]; });
      var probE = e && e.lluvia.length >= 10 ? e.lluvia.filter(function (v) { return v >= 1; }).length / e.lluvia.length : null;
      var partes = [];
      if (probF != null) partes.push([probF, 1]);
      if (probE != null) partes.push([probE, 1]);
      if (probPag.length) partes.push([wmean(probPag), 0.5]);
      var prob = partes.length ? wmean(partes) : null;
      // Si la mediana dice 0 pero la probabilidad es alta, usar el promedio del ensamble como cantidad esperable.
      if (lluvia != null && prob != null && prob >= 0.5 && lluvia < 1 && e && e.lluvia.length) lluvia = Math.max(lluvia, percentil(e.lluvia, 0.5));
      if (lluvia == null && e && e.lluvia.length) lluvia = percentil(e.lluvia, 0.5);
      var rangoLl = e && e.lluvia.length >= 10 ? [percentil(e.lluvia, 0.1), percentil(e.lluvia, 0.9)] :
        pLl.length ? [Math.min.apply(null, pLl.map(function (p) { return p[0]; })), Math.max.apply(null, pLl.map(function (p) { return p[0]; }))] : null;
      var rTx = pTx.length ? [Math.min.apply(null, pTx.map(function (p) { return p[0]; })), Math.max.apply(null, pTx.map(function (p) { return p[0]; }))] : null;
      var rTn = pTn.length ? [Math.min.apply(null, pTn.map(function (p) { return p[0]; })), Math.max.apply(null, pTn.map(function (p) { return p[0]; }))] : null;
      if (tmax == null && e && e.tmax.length) tmax = percentil(e.tmax, 0.5);
      if (tmin == null && e && e.tmin.length) tmin = percentil(e.tmin, 0.5);
      var p25 = e && e.lluvia.length >= 10 ? e.lluvia.filter(function (v) { return v >= 25; }).length / e.lluvia.length : null;
      var pHel = e && e.tmin.length >= 10 ? e.tmin.filter(function (v) { return v <= 0; }).length / e.tmin.length : null;
      var rafaga = wmean(pRf), viento = valorDiario('wind_speed_10m_max', f), et0 = valorDiario('et0_fao_evapotranspiration', f);

      // Confianza
      var pts = 0;
      var disp = Math.max(rTx ? rTx[1] - rTx[0] : 0, rTn ? rTn[1] - rTn[0] : 0);
      if (disp > 6) pts += 2; else if (disp > 3.5) pts += 1;
      if (prob != null) { if (prob > 0.3 && prob < 0.7) pts += 2; else if (prob > 0.2 && prob < 0.8) pts += 1; }
      if (rangoLl && rangoLl[1] - rangoLl[0] > 20) pts += 1;
      if (i >= 8) pts += 2; else if (i >= 4) pts += 1;
      if (vals.length < 3) pts += 1;
      var conf = pts <= 1 ? 'alta' : pts <= 3 ? 'media' : 'baja';

      var nor = normalDe(f);
      var avisos = [];
      if (tmin != null && (tmin <= 0 || (pHel != null && pHel >= 0.3))) avisos.push({ t: 'Helada', n: 'mal' });
      else if (tmin != null && tmin <= 3) avisos.push({ t: 'Posible helada agronómica', n: 'cuidado' });
      if (tmax != null && tmax >= 38) avisos.push({ t: 'Calor extremo', n: 'mal' });
      else if (tmax != null && tmax >= 35) avisos.push({ t: 'Mucho calor', n: 'cuidado' });
      if ((lluvia != null && lluvia >= 30) || (p25 != null && p25 >= 0.3)) avisos.push({ t: 'Lluvia fuerte', n: 'mal' });
      if (rafaga != null && rafaga >= 60) avisos.push({ t: 'Ráfagas fuertes', n: 'mal' });
      else if (rafaga != null && rafaga >= 45) avisos.push({ t: 'Viento fuerte', n: 'cuidado' });

      return {
        f: f, tmax: r1(tmax), tmin: r1(tmin), rTx: rTx && rTx.map(r1), rTn: rTn && rTn.map(r1),
        lluvia: lluvia == null ? null : r1(lluvia), rLl: rangoLl && rangoLl.map(r1), prob: prob == null ? null : Math.round(prob * 100) / 100,
        p25: p25, pHel: pHel, rafaga: r1(rafaga), viento: r1(viento), et0: r1(et0), conf: conf, n: vals.length,
        cod: valorDiario('weather_code', f), nubes: valorDiario('cloud_cover_mean', f), dir: valorDiario('wind_direction_10m_dominant', f),
        nTx: nor ? nor[0] : null, nTn: nor ? nor[1] : null, nLl: nor ? nor[2] : null, avisos: avisos
      };
    });

    // Comparación por fuente
    var comp = fuentes.map(function (s) {
      var v = {};
      fechas.forEach(function (f) { var x = s.valores[f]; if (x) v[f] = [num0(x.tmax), num0(x.tmin), num0(x.lluvia), num0(x.rafaga)]; });
      var ll7 = fechas.slice(0, 7).map(function (f) { return v[f] ? v[f][2] : null; });
      var ll14 = fechas.map(function (f) { return v[f] ? v[f][2] : null; });
      var alcance = fechas.filter(function (f) { return v[f]; }).length;
      return {
        id: s.id, nombre: s.nombre, origen: s.origen, tipo: s.tipo, peso: s.peso, v: v, alcance: alcance, url: s.url || '',
        ll7: ll7.filter(function (x) { return x != null; }).length >= 7 ? r1(suma(ll7)) : null,
        ll14: ll14.filter(function (x) { return x != null; }).length >= 14 ? r1(suma(ll14)) : null,
        ll7parcial: r1(suma(ll7)), dias7: ll7.filter(function (x) { return x != null; }).length,
        tx7: r1(prom(fechas.slice(0, 7).map(function (f) { return v[f] ? v[f][0] : null; }))),
        tn7: r1(prom(fechas.slice(0, 7).map(function (f) { return v[f] ? v[f][1] : null; }))),
        ac: ac[s.id] ? { n: ac[s.id].n, tx: r1(ac[s.id].maeTx), tn: r1(ac[s.id].maeTn), ll: r1(ac[s.id].maeLl), hit: ac[s.id].acierto } : null
      };
    });
    function num0(x) { return x == null || x === '' || isNaN(x) ? null : r1(Number(x)); }

    // Resumen
    var d7 = dias.slice(0, 7), d14 = dias.slice(0, 14);
    var res = {
      ll7: r1(suma(d7.map(function (d) { return d.lluvia; }))), ll14: r1(suma(d14.map(function (d) { return d.lluvia; }))),
      nl7: datos.normales ? r1(suma(d7.map(function (d) { return d.nLl; }))) : null,
      nl14: datos.normales ? r1(suma(d14.map(function (d) { return d.nLl; }))) : null,
      tx7: r1(prom(d7.map(function (d) { return d.tmax; }))), tn7: r1(prom(d7.map(function (d) { return d.tmin; }))),
      ntx7: datos.normales ? r1(prom(d7.map(function (d) { return d.nTx; }))) : null,
      ntn7: datos.normales ? r1(prom(d7.map(function (d) { return d.nTn; }))) : null,
      et7: r1(suma(d7.map(function (d) { return d.et0; }))),
      diasLluvia7: d7.filter(function (d) { return d.prob != null && d.prob >= 0.5; }).length,
      confAlta: d7.filter(function (d) { return d.conf === 'alta'; }).length
    };

    // Últimos 30 días
    var obs = observado(), pasado = [];
    for (var j = 30; j >= 1; j--) {
      var fp = sumarDias(hoy, -j), o = obs[fp];
      var np = datos.normales ? (datos.normales[fp.slice(5)] || [null, null, 0]) : null;
      pasado.push({ f: fp, ll: o && o.lluvia != null ? r1(o.lluvia) : null, medida: o ? o.medida : false, nl: np ? np[2] : null });
    }
    res.ll30 = r1(suma(pasado.map(function (p) { return p.ll; })));
    res.nl30 = datos.normales ? r1(suma(pasado.map(function (p) { return p.nl; }))) : null;
    res.medidas30 = pasado.filter(function (p) { return p.medida; }).length;

    var pulv = ventanasPulverizar();
    var Rr = {
      v: 1, id: uid(), emitido: ahoraTxt(), hoy: hoy, lugar: { nombre: datos.lugar.nombre, lat: datos.lugar.lat, lon: datos.lugar.lon },
      dias: dias, comp: comp, res: res, pasado: pasado, pulv: pulv, hayNormales: !!datos.normales,
      hayEns: Object.keys(datos.ens).length > 0, nEns: datos.ens[hoy] ? datos.ens[hoy].lluvia.length : 0
    };
    Rr.texto = redactar(Rr);
    Rr.avisos = avisosGenerales(Rr);
    return Rr;
  }

  function ventanasPulverizar() {
    var h = (datos.base && datos.base.hourly) || {}, t = h.time || [];
    var hoy = datos.hoy, horaHoy = horaActual(), filas = [];
    for (var d = 0; d < 5; d++) {
      var f = sumarDias(hoy, d), celdas = [];
      for (var hr = 6; hr <= 21; hr++) {
        var i = t.indexOf(f + 'T' + String(hr).padStart(2, '0') + ':00');
        if (i < 0) { celdas.push(null); continue; }
        var T = h.temperature_2m[i], HR = h.relative_humidity_2m[i], V = h.wind_speed_10m[i], Rf = h.wind_gusts_10m ? h.wind_gusts_10m[i] : null;
        var P = h.precipitation[i], PP = h.precipitation_probability ? h.precipitation_probability[i] : null;
        if (T == null || HR == null || V == null) { celdas.push(null); continue; }
        var dT = deltaT(T, HR), c;
        var lloviendo = (P || 0) >= 0.2 || (PP != null && PP >= 60);
        if (d === 0 && hr < horaHoy) c = 'p';
        else if (!lloviendo && V >= 5 && V <= 15 && dT >= 2 && dT <= 8 && T < 30 && (PP == null || PP < 40)) c = 'o';
        else if (!lloviendo && V >= 3 && V <= 20 && dT >= 1.5 && dT <= 10 && T < 32) c = 'c';
        else c = 'm';
        celdas.push({ c: c, t: r1(T), hr: Math.round(HR), v: Math.round(V), rf: Rf == null ? null : Math.round(Rf), dt: r1(dT), pp: PP, ll: P });
      }
      filas.push({ f: f, h: celdas });
    }
    return filas;
  }

  function avisosGenerales(Rr) {
    var lista = [];
    Rr.dias.slice(0, 10).forEach(function (d) {
      d.avisos.forEach(function (a) { lista.push({ t: a.t + ' · ' + diaCorto(d.f), n: a.n }); });
    });
    return lista;
  }

  function comparaNormal(v, n, umbralRel) {
    if (v == null || n == null) return null;
    if (n < 1) return v < 2 ? 'normal' : 'por encima';
    var r = v / n;
    if (r < 0.4) return 'muy por debajo';
    if (r < 1 - umbralRel) return 'por debajo';
    if (r > 2) return 'muy por encima';
    if (r > 1 + umbralRel) return 'por encima';
    return 'normal';
  }

  // Texto del "climatólogo": reglas sobre el consenso, la dispersión entre fuentes y la climatología.
  function redactar(Rr) {
    var D = Rr.dias, S = Rr.res, sec = [];
    var nMod = Rr.comp.filter(function (c) { return c.tipo === 'modelo'; }).length, nPag = Rr.comp.length - nMod;

    // Situación general
    var g = [];
    var cl = comparaNormal(S.ll7, S.nl7, 0.25);
    var dTx = S.tx7 != null && S.ntx7 != null ? S.tx7 - S.ntx7 : null;
    var tempTxt = dTx == null ? '' : dTx >= 2.5 ? 'más cálida de lo normal' : dTx <= -2.5 ? 'más fresca de lo normal' : dTx >= 1 ? 'algo más cálida de lo normal' : dTx <= -1 ? 'algo más fresca de lo normal' : 'con temperaturas normales para la época';
    var lluTxt = S.ll7 < 2 ? 'prácticamente sin lluvias' : S.ll7 < 10 ? 'con lluvias escasas (' + num(S.ll7) + ' mm en total)' : S.ll7 < 30 ? 'con lluvias moderadas (unos ' + num(S.ll7) + ' mm)' : 'con lluvias importantes (unos ' + num(S.ll7) + ' mm)';
    g.push('Para ' + Rr.lugar.nombre + ' se espera una semana ' + lluTxt + (tempTxt ? ' y ' + tempTxt : '') + '. ' +
      'Las máximas rondarían los ' + num(S.tx7) + ' °C y las mínimas los ' + num(S.tn7) + ' °C en promedio' +
      (S.ntx7 != null ? ' (lo normal es ' + num(S.ntx7) + ' °C y ' + num(S.ntn7) + ' °C)' : '') + '.');
    if (cl) g.push('La lluvia prevista para los próximos 7 días está ' + (cl === 'normal' ? 'dentro de lo normal' : cl + ' de lo normal') + ' (normal para estas fechas: ' + num(S.nl7) + ' mm).');
    g.push('Análisis hecho con ' + nMod + ' modelos internacionales' + (nPag ? ' y ' + nPag + ' página(s) cargada(s)' : '') +
      (Rr.hayEns ? ', más ' + Rr.nEns + ' corridas de ensamble para estimar probabilidades' : '') + '.');
    sec.push({ titulo: 'Situación general', parrafos: g });

    // Próximos 3 días
    var p3 = D.slice(0, 3).map(function (d, i) {
      var quien = i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : cap(diaLargo(d.f));
      var ll = d.prob == null ? '' : d.prob < 0.2 ? 'sin lluvias' : d.prob < 0.5 ? 'con chance de alguna lluvia aislada (' + pct(d.prob) + ')' :
        'con lluvias probables (' + pct(d.prob) + ', unos ' + num(d.lluvia) + ' mm' + (d.rLl ? ', entre ' + num(d.rLl[0]) + ' y ' + num(d.rLl[1]) + ' mm' : '') + ')';
      var vt = d.rafaga != null && d.rafaga >= 40 ? ', con ráfagas de hasta ' + num(d.rafaga) + ' km/h' : '';
      return quien + ': mínima ' + num(d.tmin) + ' °C, máxima ' + num(d.tmax) + ' °C, ' + ll + vt + '.';
    });
    sec.push({ titulo: 'Próximos 3 días', lista: p3 });

    // Días 4 a 7
    var r47 = D.slice(3, 7), t47 = [];
    if (r47.length) {
      var maxD = r47.reduce(function (a, b) { return (b.tmax || -99) > (a.tmax || -99) ? b : a; });
      var minD = r47.reduce(function (a, b) { return (b.tmin || 99) < (a.tmin || 99) ? b : a; });
      var lluD = r47.filter(function (d) { return d.prob >= 0.4; });
      t47.push('Entre el ' + diaLargo(r47[0].f) + ' y el ' + diaLargo(r47[r47.length - 1].f) + ' la máxima más alta sería el ' + diaLargo(maxD.f) + ' (' + num(maxD.tmax) + ' °C) y la mínima más baja el ' + diaLargo(minD.f) + ' (' + num(minD.tmin) + ' °C).');
      t47.push(lluD.length ? 'Hay chances de lluvia ' + unirY(lluD.map(function (d) { return 'el ' + diaLargo(d.f) + ' (' + pct(d.prob) + ')'; })) + '.' : 'No se esperan lluvias de importancia en esos días.');
    }
    sec.push({ titulo: 'Resto de la semana', parrafos: t47 });

    // Segunda semana
    var s2 = D.slice(7, 14), t2 = [];
    if (s2.length) {
      var ll2 = r1(suma(s2.map(function (d) { return d.lluvia; }))), nl2 = Rr.hayNormales ? r1(suma(s2.map(function (d) { return d.nLl; }))) : null;
      var tx2 = prom(s2.map(function (d) { return d.tmax; })), ntx2 = Rr.hayNormales ? prom(s2.map(function (d) { return d.nTx; })) : null;
      var c2 = comparaNormal(ll2, nl2, 0.3);
      t2.push('Tendencia (menor confianza): ' + (ll2 < 3 ? 'seguiría mayormente seco' : 'se insinúan lluvias por unos ' + num(ll2) + ' mm en total') +
        (c2 ? ', ' + (c2 === 'normal' ? 'cerca de lo normal' : c2 + ' de lo normal') + ' (' + num(nl2) + ' mm)' : '') +
        (tx2 != null && ntx2 != null ? ', con temperaturas ' + (tx2 - ntx2 >= 1.5 ? 'por encima' : tx2 - ntx2 <= -1.5 ? 'por debajo' : 'cerca') + ' de lo normal' : '') + '.');
      var baja = s2.filter(function (d) { return d.conf === 'baja'; }).length;
      if (baja >= 4) t2.push('Los modelos todavía no se ponen de acuerdo para esa semana: conviene volver a mirar en unos días.');
    }
    sec.push({ titulo: 'Segunda semana', parrafos: t2 });

    // Eventos de lluvia
    var eventos = [], actual = null;
    D.forEach(function (d) {
      if (d.prob != null && d.prob >= 0.45 && (d.lluvia || 0) >= 1) {
        if (!actual) { actual = { desde: d.f, hasta: d.f, mm: 0, lo: 0, hi: 0, pmax: 0 }; eventos.push(actual); }
        actual.hasta = d.f; actual.mm += d.lluvia || 0; actual.pmax = Math.max(actual.pmax, d.prob);
        if (d.rLl) { actual.lo += d.rLl[0]; actual.hi += d.rLl[1]; }
      } else actual = null;
    });
    var tl = [];
    if (!eventos.length) tl.push('En los próximos 14 días no aparece ningún evento de lluvia con buena probabilidad. ' + (S.ll14 > 3 ? 'Los ' + num(S.ll14) + ' mm del total vienen de lluvias aisladas e inciertas.' : ''));
    eventos.forEach(function (ev) {
      tl.push((ev.desde === ev.hasta ? cap(diaLargo(ev.desde)) : 'Del ' + diaLargo(ev.desde) + ' al ' + diaLargo(ev.hasta)) + ': unos ' + num(ev.mm) + ' mm' +
        (ev.hi ? ' (rango probable ' + num(ev.lo) + ' a ' + num(ev.hi) + ' mm)' : '') + ', probabilidad ' + pct(ev.pmax) + '.');
    });
    sec.push({ titulo: 'Lluvias', lista: tl });

    // Riesgos
    var rg = [];
    D.slice(0, 10).forEach(function (d) { d.avisos.forEach(function (a) { rg.push(cap(diaLargo(d.f)) + ': ' + a.t.toLowerCase() + (/ráfaga|viento/i.test(a.t) ? ' (' + num(d.rafaga) + ' km/h)' : a.t.indexOf('alor') >= 0 ? ' (' + num(d.tmax) + ' °C)' : a.t.indexOf('elada') >= 0 ? ' (mínima ' + num(d.tmin) + ' °C)' : a.t.indexOf('Lluvia') >= 0 ? ' (' + num(d.lluvia) + ' mm, hasta ' + num(d.rLl ? d.rLl[1] : d.lluvia) + ' mm)' : '') + '.'); }); });
    if (!rg.length) rg.push('No se ven riesgos importantes (heladas, calor extremo, lluvias fuertes o viento) en los próximos 10 días.');
    rg.push('Las tormentas fuertes y el granizo se definen a último momento: ante cualquier duda, mirar las alertas del SMN.');
    sec.push({ titulo: 'Riesgos', lista: rg });

    // Recomendaciones para el campo
    var rc = [];
    var buenas = resumenVentanas(Rr.pulv);
    rc.push(buenas.length ? 'Pulverizaciones: los mejores momentos son ' + buenas.slice(0, 4).join('; ') + '.' : 'Pulverizaciones: en los próximos 5 días casi no hay horas con buenas condiciones (viento, Delta T o lluvia). Revisar la grilla hora por hora.');
    var seco = 0, mejorSeco = 0, inicioSeco = null, mejorInicio = null;
    D.slice(0, 10).forEach(function (d) {
      if (d.prob != null && d.prob < 0.3) { if (!seco) inicioSeco = d.f; seco++; if (seco > mejorSeco) { mejorSeco = seco; mejorInicio = inicioSeco; } } else seco = 0;
    });
    if (mejorSeco >= 3) rc.push('Labores y cosecha: hay una ventana de ' + mejorSeco + ' días secos desde el ' + diaLargo(mejorInicio) + '.');
    else rc.push('Labores y cosecha: no hay ventanas largas sin chance de lluvia; planificar por pocos días.');
    if (S.et7 != null) {
      var bal = r1(S.ll7 - S.et7);
      rc.push('Balance de agua de la semana: lluvia ' + num(S.ll7) + ' mm menos evaporación de los cultivos (' + num(S.et7) + ' mm) = ' + num(bal) + ' mm. ' +
        (bal < -25 ? 'El suelo va a perder humedad rápido: cuidar la siembra y los cultivos en etapas críticas.' : bal < -10 ? 'El suelo va a ir perdiendo humedad.' : bal > 15 ? 'Debería mejorar la humedad del suelo.' : 'La humedad del suelo se mantendría parecida.'));
    }
    if (S.ll30 != null && S.nl30 != null) {
      var c30 = comparaNormal(S.ll30, S.nl30, 0.25);
      rc.push('En los últimos 30 días llovieron ' + num(S.ll30) + ' mm' + (Rr.res.medidas30 ? '' : ' (estimado)') + ', ' + (c30 === 'normal' ? 'cerca de lo normal' : c30 + ' de lo normal') + ' (' + num(S.nl30) + ' mm).');
    }
    if (esTresLomas(Rr.lugar) && lluviaReal.estado === 'ok') {
      var LR = resumenLluviaReal(Rr.hoy);
      if (LR && LR.ultimo) {
        var cm = comparaNormal(LR.ultimo.mm, LR.ultimo.normal, 0.25);
        rc.push('Lluvia medida en Tres Lomas: en ' + nombreMes(LR.ultimo).toLowerCase() + ' llovieron ' + num(LR.ultimo.mm) + ' mm, ' + (cm === 'normal' ? 'cerca de lo normal' : cm + ' de lo normal') + ' (' + num(LR.ultimo.normal) + ' mm). En ' + LR.anio + ' van ' + num(LR.acum) + ' mm, contra ' + num(LR.acumNormal) + ' mm normales para esos meses.');
      }
    }
    if (D.slice(0, 7).some(function (d) { return d.tmax >= 35; })) rc.push('Con máximas de 35 °C o más, evitar aplicar en las horas de calor y tener en cuenta el estrés en cultivos en floración.');
    if (D.slice(0, 7).some(function (d) { return d.tmin != null && d.tmin <= 3; })) rc.push('Con mínimas cercanas a 0 °C, cuidar cultivos sensibles a heladas y no aplicar herbicidas con heladas cerca.');
    sec.push({ titulo: 'Recomendaciones para el campo', lista: rc });

    // Confianza
    var cf = [];
    var altas = D.slice(0, 7).filter(function (d) { return d.conf === 'alta'; }).length;
    cf.push('Confianza de la semana: ' + (altas >= 5 ? 'alta' : altas >= 3 ? 'media' : 'baja') + ' (' + altas + ' de 7 días con fuentes bien de acuerdo).');
    var cons7 = S.ll7, raro = null;
    Rr.comp.forEach(function (c) {
      if (c.ll7 == null) return;
      var dif = c.ll7 - cons7;
      if (Math.abs(dif) >= Math.max(10, cons7 * 0.8) && (!raro || Math.abs(dif) > Math.abs(raro.dif))) raro = { c: c, dif: dif };
    });
    if (raro) cf.push(raro.c.nombre + ' se separa del resto: da ' + num(raro.c.ll7) + ' mm para la semana contra ' + num(cons7) + ' mm del consenso. Se le da menos importancia.');
    var lluvias7 = Rr.comp.filter(function (c) { return c.ll7 != null; }).map(function (c) { return c.ll7; });
    if (lluvias7.length >= 3) cf.push('Entre todas las fuentes, la lluvia de la semana va de ' + num(Math.min.apply(null, lluvias7)) + ' a ' + num(Math.max.apply(null, lluvias7)) + ' mm.');
    sec.push({ titulo: 'Qué tan seguro es', parrafos: cf });
    return sec;
  }

  function resumenVentanas(pulv) {
    var out = [];
    pulv.forEach(function (fila) {
      var ini = null, fin = null;
      var cerrar = function () { if (ini != null && fin - ini >= 2) out.push(diaLargo(fila.f) + ' de ' + ini + ' a ' + (fin + 1) + ' h'); ini = null; };
      fila.h.forEach(function (c, k) {
        var hr = k + 6;
        if (c && c.c === 'o') { if (ini == null) ini = hr; fin = hr; } else cerrar();
      });
      cerrar();
    });
    return out;
  }

  // ---------------------------------------------------------------------------
  // Pantalla
  // ---------------------------------------------------------------------------
  function analizarYMostrar() {
    if (!datos) return;
    R = analizar();
    mostrar(R);
  }

  function mostrar(Rr) {
    var S = Rr.res;
    // Indicadores
    var tiles = [
      { t: 'Lluvia próximos 7 días', v: num(S.ll7) + ' <small>mm</small>', n: S.nl7 != null ? 'Normal: ' + num(S.nl7) + ' mm' : '' },
      { t: 'Lluvia próximos 14 días', v: num(S.ll14) + ' <small>mm</small>', n: S.nl14 != null ? 'Normal: ' + num(S.nl14) + ' mm' : '' },
      { t: 'Máxima promedio (7 días)', v: num(S.tx7) + ' <small>°C</small>', n: S.ntx7 != null ? 'Normal: ' + num(S.ntx7) + ' °C' : '' },
      { t: 'Mínima promedio (7 días)', v: num(S.tn7) + ' <small>°C</small>', n: S.ntn7 != null ? 'Normal: ' + num(S.ntn7) + ' °C' : '' },
      { t: 'Días con lluvia probable', v: S.diasLluvia7 + ' <small>de 7</small>', n: 'Probabilidad de 50% o más' }
    ];
    $('tiles').innerHTML = tiles.map(htmlTile).join('');
    mostrarSemana(Rr);
    $('avisos').innerHTML = Rr.avisos.length ? Rr.avisos.map(function (a) { return '<span class="chip chip-' + a.n + '">⚠ ' + esc(a.t) + '</span>'; }).join('') :
      '<span class="chip chip-ok">✓ Sin avisos importantes en 10 días</span>';
    $('informe-texto').innerHTML = Rr.texto.map(function (s) {
      return '<h4>' + esc(s.titulo) + '</h4>' + (s.parrafos || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') +
        (s.lista ? '<ul>' + s.lista.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' : '');
    }).join('');

    mostrarTablaConsenso(Rr);
    mostrarComparacion(Rr);
    mostrarTablaFuentes(Rr);
    mostrarPulverizar(Rr);
    mostrarContexto(Rr);
    dibujarTodos(Rr);
    mostrarAciertos();
  }

  // ---------------------------------------------------------------------------
  // Próximos 7 días: estado del cielo con íconos (estilo de las páginas del tiempo)
  // ---------------------------------------------------------------------------
  // El ícono sale del consenso (probabilidad y milímetros) y, para la nubosidad y las tormentas,
  // del modelo principal (código WMO y cobertura de nubes de Open-Meteo).
  var CIELO = {
    sol: { txt: 'Soleado', emoji: '☀️' },
    solnube: { txt: 'Nubes y claros', emoji: '⛅' },
    nube: { txt: 'Nublado', emoji: '☁️' },
    chaparron: { txt: 'Chaparrones aislados', emoji: '🌦️' },
    lluvia: { txt: 'Lluvia', emoji: '🌧️' },
    tormenta: { txt: 'Tormentas', emoji: '⛈️' }
  };
  function tipoCielo(d) {
    var cod = d.cod, nubes = d.nubes, prob = d.prob, ll = d.lluvia || 0;
    var tormentoso = cod != null && cod >= 95;
    if (prob != null && prob >= 0.5 && ll >= 1) return tormentoso ? 'tormenta' : 'lluvia';
    if ((prob != null && prob >= 0.3) || ll >= 1) return tormentoso ? 'tormenta' : 'chaparron';
    var codLluvia = cod != null && ((cod >= 51 && cod <= 67) || (cod >= 80 && cod <= 82));
    if (codLluvia && (ll >= 0.2 || (prob != null && prob >= 0.15))) return 'chaparron';
    if (nubes != null) return nubes < 25 ? 'sol' : nubes < 65 ? 'solnube' : 'nube';
    if (cod != null) return cod <= 1 ? 'sol' : cod === 2 ? 'solnube' : 'nube';
    return 'solnube';
  }
  var RUMBOS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  function rumbo(g) { return g == null || isNaN(g) ? '' : RUMBOS[Math.round(((g % 360) + 360) % 360 / 45) % 8]; }
  function svgIcono(k) {
    var sol = function (cx, cy, r) {
      var rayos = '';
      for (var i = 0; i < 8; i++) {
        var a = i * Math.PI / 4, r1_ = r + 4, r2 = r + 9;
        rayos += '<line x1="' + (cx + r1_ * Math.cos(a)).toFixed(1) + '" y1="' + (cy + r1_ * Math.sin(a)).toFixed(1) + '" x2="' + (cx + r2 * Math.cos(a)).toFixed(1) + '" y2="' + (cy + r2 * Math.sin(a)).toFixed(1) + '"/>';
      }
      return '<g class="ic-sol"><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/><g class="ic-rayos">' + rayos + '</g></g>';
    };
    var nube = function (dx, dy, cls) {
      return '<path class="' + cls + '" transform="translate(' + dx + ' ' + dy + ')" d="M16 50h30a10 10 0 0 0 1.3-19.9A14 14 0 0 0 20 32.4 9 9 0 0 0 16 50z"/>';
    };
    var gotas = function (xs) { return '<g class="ic-gota">' + xs.map(function (x) { return '<line x1="' + x + '" y1="52" x2="' + (x - 3) + '" y2="60"/>'; }).join('') + '</g>'; };
    var rayo = '<path class="ic-rayo" d="M34 46l-6 9h5l-3 8 9-11h-5l3-6z"/>';
    var c = '';
    if (k === 'sol') c = sol(32, 32, 11);
    else if (k === 'solnube') c = sol(24, 22, 8) + nube(4, 4, 'ic-nube');
    else if (k === 'nube') c = nube(-6, -4, 'ic-nube ic-nube-atras') + nube(2, 2, 'ic-nube');
    else if (k === 'chaparron') c = sol(24, 18, 7) + nube(4, -4, 'ic-nube') + gotas([30, 40]);
    else if (k === 'lluvia') c = nube(0, -6, 'ic-nube ic-nube-lluvia') + gotas([24, 33, 42]);
    else c = nube(0, -8, 'ic-nube ic-nube-tormenta') + rayo + gotas([22, 46]);
    return '<svg class="ic" viewBox="0 0 64 64" aria-hidden="true">' + c + '</svg>';
  }
  function flechaViento(g) {
    if (g == null || isNaN(g)) return '';
    // La dirección es de dónde viene el viento; la flecha (dibujada hacia abajo = viento del norte) apunta hacia dónde va.
    return '<svg class="ic-flecha" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(' + Math.round(g) + 'deg)"><path d="M12 3v15m0 0l-5-5m5 5l5-5"/></svg>';
  }
  function etiquetaDia(f, i) {
    if (i === 0) return 'Hoy';
    if (i === 1) return 'Mañana';
    var d = aFecha(f);
    return cap(d.toLocaleDateString('es-AR', { weekday: 'long', timeZone: 'UTC' }));
  }
  function fechaCorta(f) { var d = aFecha(f); return d.getUTCDate() + ' ' + d.toLocaleDateString('es-AR', { month: 'short', timeZone: 'UTC' }).replace('.', ''); }
  function hayLluvia(d) { return (d.prob != null && d.prob >= 0.15) || (d.lluvia != null && d.lluvia >= 0.5); }
  function mostrarSemana(Rr) {
    var el = $('semana'); if (!el) return;
    var D = Rr.dias.slice(0, 7);
    el.innerHTML = '<h3 class="semana-titulo">Próximos 7 días</h3><div class="semana-fila">' + D.map(function (d, i) {
      var k = tipoCielo(d), c = CIELO[k];
      var lluvia = hayLluvia(d) ?
        '<div class="sd-lluvia"><b>' + pct(d.prob) + '</b><span>' + num(d.lluvia, d.lluvia > 0 && d.lluvia < 10 ? 1 : 0) + ' mm</span></div>' :
        '<div class="sd-lluvia sd-seco"><span>Sin lluvia</span></div>';
      var viento = (d.viento != null || d.rafaga != null) ?
        '<div class="sd-viento" title="' + (d.dir != null ? 'Viento del ' + rumbo(d.dir) + '. ' : '') + 'Viento máximo y ráfagas">' + flechaViento(d.dir) +
        '<span>' + (d.dir != null ? rumbo(d.dir) + ' ' : '') + num(d.viento) + '–' + num(d.rafaga) + ' km/h</span></div>' : '';
      return '<div class="sd' + (i === 0 ? ' sd-hoy' : '') + '" title="' + esc(c.txt) + '">' +
        '<div class="sd-dia">' + esc(etiquetaDia(d.f, i)) + '</div><div class="sd-fecha">' + esc(fechaCorta(d.f)) + '</div>' +
        svgIcono(k) + '<div class="sd-cielo">' + esc(c.txt) + '</div>' + lluvia +
        '<div class="sd-temp"><span class="sd-max">' + num(d.tmax) + '°</span> / <span class="sd-min">' + num(d.tmin) + '°</span></div>' + viento +
        (d.avisos && d.avisos.length ? '<div class="sd-aviso">⚠ ' + esc(d.avisos.map(function (a) { return a.t; }).join(', ')) + '</div>' : '') +
        '</div>';
    }).join('') + '</div><p class="ayuda">Consenso de todos los modelos. El ícono resume la probabilidad de lluvia y la nubosidad; en rojo la máxima y en azul la mínima. Viento: dirección de donde viene, velocidad máxima y ráfagas.</p>';
  }
  // Ícono simple dibujado en el PDF (jsPDF no tiene emojis).
  function iconoPDF(doc, k, cx, cy, s) {
    function sol(x, y, r) {
      doc.setDrawColor(242, 169, 0); doc.setFillColor(244, 180, 0); doc.setLineWidth(0.45 * s);
      doc.circle(x, y, r, 'F');
      for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4; doc.line(x + (r + 0.6 * s) * Math.cos(a), y + (r + 0.6 * s) * Math.sin(a), x + (r + 1.6 * s) * Math.cos(a), y + (r + 1.6 * s) * Math.sin(a)); }
    }
    function nube(x, y, col) {
      doc.setFillColor.apply(doc, col);
      doc.circle(x - 1.6 * s, y + 0.6 * s, 1.5 * s, 'F'); doc.circle(x + 0.3 * s, y - 0.5 * s, 2.1 * s, 'F'); doc.circle(x + 2.2 * s, y + 0.7 * s, 1.4 * s, 'F');
      doc.roundedRect(x - 3.1 * s, y + 0.6 * s, 6.7 * s, 1.5 * s, 0.7 * s, 0.7 * s, 'F');
    }
    function gotas(xs, y) { doc.setDrawColor(47, 111, 176); doc.setLineWidth(0.45 * s); xs.forEach(function (x) { doc.line(cx + x * s, y, cx + (x - 0.5) * s, y + 1.3 * s); }); }
    var claro = [205, 212, 220], medio = [170, 180, 191], oscuro = [128, 139, 151];
    if (k === 'sol') sol(cx, cy, 1.8 * s);
    else if (k === 'solnube') { sol(cx - 1.2 * s, cy - 1.1 * s, 1.3 * s); nube(cx + 0.5 * s, cy + 0.6 * s, claro); }
    else if (k === 'nube') { nube(cx - 0.8 * s, cy - 0.6 * s, [222, 226, 231]); nube(cx + 0.6 * s, cy + 0.5 * s, claro); }
    else if (k === 'chaparron') { sol(cx - 1.2 * s, cy - 1.6 * s, 1.1 * s); nube(cx + 0.4 * s, cy - 0.2 * s, claro); gotas([-0.4, 1.2], cy + 2.4 * s); }
    else if (k === 'lluvia') { nube(cx, cy - 0.6 * s, medio); gotas([-1.4, 0, 1.4], cy + 1.9 * s); }
    else {
      nube(cx, cy - 0.9 * s, oscuro);
      doc.setFillColor(244, 180, 0);
      doc.triangle(cx + 0.4 * s, cy + 1.0 * s, cx - 0.9 * s, cy + 2.6 * s, cx + 0.1 * s, cy + 2.6 * s, 'F');
      doc.triangle(cx + 0.5 * s, cy + 2.2 * s, cx - 0.4 * s, cy + 4.0 * s, cx + 1.1 * s, cy + 2.2 * s, 'F');
      gotas([-1.8, 2.2], cy + 1.8 * s);
    }
  }

  function htmlTile(x) { return '<div class="tile"><div class="t-titulo">' + esc(x.t) + '</div><div class="t-valor">' + x.v + '</div><div class="t-nota">' + esc(x.n || '') + '</div></div>'; }
  function htmlConf(c) { return '<span class="conf conf-' + c + '">' + c + '</span>'; }

  function mostrarTablaConsenso(Rr) {
    var h = '<thead><tr><th>Día</th><th>Mín °C</th><th>Máx °C</th><th>Lluvia mm</th><th>Rango mm</th><th>Prob. lluvia</th><th>Ráfagas km/h</th><th>Confianza</th><th>Fuentes</th><th>Avisos</th></tr></thead><tbody>';
    Rr.dias.forEach(function (d) {
      h += '<tr><td>' + esc(cap(diaCorto(d.f))) + '</td><td>' + num(d.tmin) + '</td><td>' + num(d.tmax) + '</td><td><b>' + num(d.lluvia, d.lluvia > 0 && d.lluvia < 10 ? 1 : 0) + '</b></td>' +
        '<td><small>' + (d.rLl && d.rLl[1] >= 0.5 ? num(d.rLl[0]) + '–' + num(d.rLl[1]) : '—') + '</small></td><td>' + pct(d.prob) + '</td><td>' + num(d.rafaga) + '</td><td>' + htmlConf(d.conf) + '</td><td>' + d.n + '</td>' +
        '<td class="izq">' + (d.avisos.map(function (a) { return esc(a.t); }).join(', ') || '<span class="apagado">—</span>') + '</td></tr>';
    });
    $('tabla-consenso').innerHTML = h + '</tbody>';
  }

  var IDX_VAR = { tmax: 0, tmin: 1, lluvia: 2, viento: 3 };
  function mostrarComparacion(Rr) {
    var vr = $('comp-variable').value, ix = IDX_VAR[vr], fechas = Rr.dias.map(function (d) { return d.f; });
    var cons = Rr.dias.map(function (d) { return vr === 'tmax' ? d.tmax : vr === 'tmin' ? d.tmin : vr === 'lluvia' ? d.lluvia : d.rafaga; });
    var h = '<thead><tr><th>Fuente</th>' + fechas.map(function (f) { return '<th>' + esc(diaCorto(f)) + '</th>'; }).join('') + (vr === 'lluvia' ? '<th>7 días</th><th>14 días</th>' : '') + '</tr></thead><tbody>';
    h += '<tr class="fila-consenso"><td>Consenso</td>' + cons.map(function (v) { return '<td>' + num(v, vr === 'lluvia' && v > 0 && v < 10 ? 1 : 0) + '</td>'; }).join('') +
      (vr === 'lluvia' ? '<td>' + num(Rr.res.ll7) + '</td><td>' + num(Rr.res.ll14) + '</td>' : '') + '</tr>';
    Rr.comp.forEach(function (c) {
      h += '<tr><td>' + esc(c.nombre) + (c.tipo === 'pagina' ? ' <small>(página)</small>' : '') + '</td>';
      fechas.forEach(function (f, i) {
        var v = c.v[f] ? c.v[f][ix] : null, k = cons[i], cls = '', marca = '';
        if (v != null && k != null) {
          var umbral = vr === 'lluvia' ? Math.max(8, k * 0.8) : vr === 'viento' ? 15 : 3;
          if (v - k >= umbral) { cls = 'dif-alta'; marca = ' ▲'; } else if (k - v >= umbral) { cls = 'dif-baja'; marca = ' ▼'; }
        }
        h += '<td class="' + cls + '">' + (v == null ? '<span class="apagado">·</span>' : num(v, vr === 'lluvia' && v > 0 && v < 10 ? 1 : 0) + marca) + '</td>';
      });
      if (vr === 'lluvia') h += '<td>' + (c.ll7 != null ? num(c.ll7) : '<span class="apagado">—</span>') + '</td><td>' + (c.ll14 != null ? num(c.ll14) : '<span class="apagado">—</span>') + '</td>';
      h += '</tr>';
    });
    $('tabla-comparacion').innerHTML = h + '</tbody>';
  }

  function mostrarTablaFuentes(Rr) {
    var h = '<thead><tr><th>Fuente</th><th>Origen</th><th>Alcance</th><th>Lluvia 7 días</th><th>Máx. prom.</th><th>Mín. prom.</th><th>Peso</th></tr></thead><tbody>';
    Rr.comp.forEach(function (c) {
      h += '<tr><td>' + esc(c.nombre) + '</td><td class="izq"><small>' + esc(c.origen) + '</small></td><td>' + c.alcance + ' días</td><td>' +
        (c.ll7 != null ? num(c.ll7) + ' mm' : c.dias7 ? num(c.ll7parcial) + ' mm <small>(' + c.dias7 + ' días)</small>' : '—') + '</td><td>' + num(c.tx7) + ' °C</td><td>' + num(c.tn7) + ' °C</td><td>' + num(c.peso, 2) + '</td></tr>';
    });
    $('tabla-fuentes').innerHTML = h + '</tbody>';
  }

  function mostrarPulverizar(Rr) {
    var h = '<thead><tr><th>Día</th>';
    for (var hr = 6; hr <= 21; hr++) h += '<th>' + hr + '</th>';
    h += '</tr></thead><tbody>';
    Rr.pulv.forEach(function (fila, i) {
      h += '<tr><td>' + esc(cap(diaCorto(fila.f))) + '</td>';
      fila.h.forEach(function (c, k) {
        if (!c) { h += '<td></td>'; return; }
        var s = c.c === 'o' ? '✓' : c.c === 'c' ? '~' : c.c === 'p' ? '·' : '✗';
        var cls = c.c === 'o' ? 'ok' : c.c === 'c' ? 'cuidado' : c.c === 'p' ? 'pasada' : 'mal';
        h += '<td><button type="button" class="pv pv-' + cls + '" data-d="' + i + '" data-h="' + k + '" aria-label="' + (k + 6) + ' h">' + s + '</button></td>';
      });
      h += '</tr>';
    });
    $('tabla-pulverizar').innerHTML = h + '</tbody>';
    var v = resumenVentanas(Rr.pulv);
    $('pulv-detalle').textContent = v.length ? 'Mejores momentos: ' + v.join('; ') + '.' : 'No hay bloques de 3 horas seguidas con buenas condiciones.';
  }
  function detallePulv(e) {
    var b = e.target.closest('.pv');
    if (!b || !R) return;
    var fila = R.pulv[+b.dataset.d], c = fila.h[+b.dataset.h];
    if (!c || c.c === 'p') return;
    var motivos = [];
    if (c.v < 5) motivos.push('viento muy suave (riesgo de inversión térmica)');
    if (c.v > 15) motivos.push('viento fuerte (deriva)');
    if (c.dt < 2) motivos.push('Delta T bajo (gotas que no se evaporan, escurrimiento)');
    if (c.dt > 8) motivos.push('Delta T alto (evaporación de gotas)');
    if (c.t >= 30) motivos.push('mucho calor');
    if ((c.ll || 0) >= 0.2 || (c.pp != null && c.pp >= 40)) motivos.push('posible lluvia');
    $('pulv-detalle').textContent = cap(diaLargo(fila.f)) + ' a las ' + (+b.dataset.h + 6) + ' h: ' + num(c.t) + ' °C, humedad ' + c.hr + '%, viento ' + c.v + ' km/h' +
      (c.rf != null ? ' (ráfagas ' + c.rf + ')' : '') + ', Delta T ' + num(c.dt, 1) + (c.pp != null ? ', prob. lluvia ' + c.pp + '%' : '') + '. ' +
      (motivos.length ? 'Ojo: ' + motivos.join(', ') + '.' : 'Buenas condiciones.');
  }

  function mostrarContexto(Rr) {
    var S = Rr.res;
    var c30 = comparaNormal(S.ll30, S.nl30, 0.25);
    $('contexto').innerHTML = [
      { t: 'Últimos 30 días', v: num(S.ll30) + ' <small>mm</small>', n: (S.medidas30 ? S.medidas30 + ' días medidos con pluviómetro' : 'Estimado por satélite y modelos') },
      { t: 'Normal para esos 30 días', v: num(S.nl30) + ' <small>mm</small>', n: c30 ? 'Quedó ' + (c30 === 'normal' ? 'cerca de lo normal' : c30 + ' de lo normal') : '' },
      { t: 'Próximos 14 días', v: num(S.ll14) + ' <small>mm</small>', n: S.nl14 != null ? 'Normal: ' + num(S.nl14) + ' mm' : '' }
    ].map(htmlTile).join('');
    mostrarLluviaReal(Rr);
    mostrarRegistros();
  }

  // ---------------------------------------------------------------------------
  // Lluvia real medida en Tres Lomas (datos de la página lluvias-tres-lomas.vercel.app)
  // ---------------------------------------------------------------------------
  var URL_LLUVIAS_TL = 'https://lluvias-tres-lomas.vercel.app/';
  var MESES_K = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var MESES_N = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  var lluviaReal = { estado: 'cargando', filas: null };
  function cargarLluviaReal() {
    var sc = document.createElement('script');
    sc.src = URL_LLUVIAS_TL + 'datos.js?v=' + new Date().toISOString().slice(0, 13);
    sc.onload = function () {
      lluviaReal.filas = Array.isArray(window.LLUVIAS) ? window.LLUVIAS : null;
      lluviaReal.estado = lluviaReal.filas ? 'ok' : 'error';
      analizarYMostrar();
    };
    sc.onerror = function () { lluviaReal.estado = 'error'; if (R) mostrarLluviaReal(R); };
    document.head.appendChild(sc);
  }
  function esTresLomas(l) { return l && Math.abs(l.lat - (-36.457)) < 0.25 && Math.abs(l.lon - (-62.862)) < 0.3; }
  // Últimos 12 meses con su normal 1991-2020 (promedio de la misma serie).
  function resumenLluviaReal(hoyF) {
    var F = lluviaReal.filas; if (!F) return null;
    var porAnio = {}; F.forEach(function (x) { porAnio[x.anio] = x; });
    var normal = MESES_K.map(function (k) {
      var v = []; for (var a = 1991; a <= 2020; a++) if (porAnio[a] && porAnio[a][k] != null) v.push(porAnio[a][k]);
      return v.length ? suma(v) / v.length : null;
    });
    var a0 = +hoyF.slice(0, 4), m0 = +hoyF.slice(5, 7) - 1, meses = [];
    for (var j = 12; j >= 0; j--) {
      var m = m0 - j, a = a0; while (m < 0) { m += 12; a--; }
      var v = porAnio[a] ? porAnio[a][MESES_K[m]] : null;
      meses.push({ anio: a, mes: m, mm: v == null ? null : v, normal: normal[m], actual: j === 0 });
    }
    var ultimo = null; for (var i = meses.length - 1; i >= 0; i--) if (meses[i].mm != null) { ultimo = meses[i]; break; }
    var anio = porAnio[a0], acum = 0, accN = 0, nMes = 0;
    if (anio) MESES_K.forEach(function (k, i) { if (anio[k] != null) { acum += anio[k]; accN += normal[i] || 0; nMes++; } });
    return { meses: meses, ultimo: ultimo, anio: a0, acum: r1(acum), acumNormal: r1(accN), nMes: nMes };
  }
  function nombreMes(x) { return MESES_N[x.mes] + ' ' + x.anio; }
  function mostrarLluviaReal(Rr) {
    var el = $('lluvia-real'); if (!el) return;
    if (!esTresLomas(Rr.lugar)) { el.innerHTML = ''; return; }
    if (lluviaReal.estado === 'cargando') { el.innerHTML = '<p class="ayuda">Cargando la lluvia medida en Tres Lomas…</p>'; return; }
    var Z = lluviaReal.estado === 'ok' ? resumenLluviaReal(Rr.hoy) : null;
    if (!Z) { el.innerHTML = '<p class="ayuda">No se pudo leer la lluvia medida desde <a href="' + URL_LLUVIAS_TL + '" target="_blank" rel="noopener">lluvias-tres-lomas</a>. Probá de nuevo más tarde.</p>'; return; }
    var max = Math.max.apply(null, Z.meses.map(function (x) { return Math.max(x.mm || 0, x.normal || 0); }).concat([1]));
    var h = '<h3>Lluvia real por mes en Tres Lomas</h3><p class="ayuda">Lo que midió el pluviómetro, mes por mes, según <a href="' + URL_LLUVIAS_TL + '" target="_blank" rel="noopener">lluvias-tres-lomas.vercel.app</a>. Se actualiza sola cuando se carga un mes nuevo en esa página. La normal es el promedio 1991-2020 de la misma serie.</p>';
    h += '<div class="tiles">' + [
      Z.ultimo ? { t: 'Último mes cargado: ' + nombreMes(Z.ultimo), v: num(Z.ultimo.mm, 1) + ' <small>mm</small>', n: 'Normal: ' + num(Z.ultimo.normal) + ' mm (' + pct(Z.ultimo.normal ? Z.ultimo.mm / Z.ultimo.normal : null) + ')' } : null,
      { t: 'Acumulado ' + Z.anio + ' (' + Z.nMes + (Z.nMes === 1 ? ' mes' : ' meses') + ')', v: num(Z.acum) + ' <small>mm</small>', n: 'Normal para esos meses: ' + num(Z.acumNormal) + ' mm' }
    ].filter(Boolean).map(htmlTile).join('') + '</div>';
    h += '<div class="tabla-scroll"><table class="tabla tabla-real"><thead><tr><th>Mes</th><th>Llovió mm</th><th>Normal mm</th><th>Diferencia</th><th class="izq">Comparación</th></tr></thead><tbody>' +
      Z.meses.slice().reverse().map(function (x) {
        var dif = x.mm != null && x.normal != null ? x.mm - x.normal : null;
        return '<tr' + (x.actual ? ' class="fila-mes-actual"' : '') + '><td>' + MESES_N[x.mes] + ' ' + x.anio + '</td><td><b>' + (x.mm == null ? '<span class="apagado">' + (x.actual ? 'en curso' : 'sin dato') + '</span>' : num(x.mm, 1)) + '</b></td><td>' + num(x.normal) + '</td>' +
          '<td class="' + (dif == null ? '' : dif >= 0 ? 'dif-baja' : 'dif-alta') + '">' + (dif == null ? '—' : (dif >= 0 ? '+' : '') + num(dif)) + '</td>' +
          '<td class="izq"><div class="barra-real"><span class="br-mm" style="width:' + ((x.mm || 0) / max * 100).toFixed(1) + '%"></span><span class="br-normal" style="left:' + ((x.normal || 0) / max * 100).toFixed(1) + '%"></span></div></td></tr>';
      }).join('') + '</tbody></table></div><p class="ayuda">Barra azul: lo que llovió. Raya gris: lo normal para ese mes.</p>';
    el.innerHTML = h;
  }

  function mostrarRegistros() {
    var reg = registrosLugar(), fs = Object.keys(reg).sort().reverse();
    $('lista-registros').innerHTML = fs.length ? fs.slice(0, 40).map(function (f) {
      return '<div class="item"><span>' + fechaTxt(f) + ': <b>' + num(reg[f], 1) + ' mm</b></span><button type="button" class="boton boton-texto" data-borrar-reg="' + f + '">Borrar</button></div>';
    }).join('') + (fs.length > 40 ? '<p class="ayuda">Y ' + (fs.length - 40) + ' registros más anteriores.</p>' : '') : '<p class="ayuda">Todavía no cargaste lluvias medidas para este lugar.</p>';
  }

  function mostrarAciertos() {
    var ac = aciertos(), ids = Object.keys(ac).filter(function (id) { return ac[id].n > 0; });
    if (!ids.length) {
      $('tabla-aciertos').innerHTML = '<tbody><tr><td class="izq">Todavía no hay días para comparar. Volvé a abrir la página mañana: a partir de ahí se va armando esta tabla sola.</td></tr></tbody>';
      return;
    }
    ids.sort(function (a, b) { return ((ac[a].maeTx || 9) + (ac[a].maeLl || 9)) - ((ac[b].maeTx || 9) + (ac[b].maeLl || 9)); });
    var h = '<thead><tr><th>Modelo</th><th>Días comparados</th><th>Error máx. °C</th><th>Error mín. °C</th><th>Error lluvia mm</th><th>Acierta si llueve o no</th><th>Peso</th></tr></thead><tbody>';
    ids.forEach(function (id) {
      var a = ac[id], m = MODELOS.filter(function (x) { return x.id === id; })[0];
      if (!m) return;
      h += '<tr><td>' + esc(m.nombre) + '</td><td>' + a.n + '</td><td>' + num(a.maeTx, 1) + '</td><td>' + num(a.maeTn, 1) + '</td><td>' + num(a.maeLl, 1) + '</td><td>' + pct(a.acierto) + '</td><td>' +
        num(m.peso * (a.factor || 1), 2) + (a.factor ? '' : ' <small>(faltan días)</small>') + '</td></tr>';
    });
    $('tabla-aciertos').innerHTML = h + '</tbody>';
  }

  // ---------------------------------------------------------------------------
  // Gráficos (canvas propio, sin librerías)
  // ---------------------------------------------------------------------------
  var graficos = {};
  function specsDe(Rr) {
    var x = Rr.dias.map(function (d) { return cap(diaCorto(d.f)); });
    var D = Rr.dias, sp = {};
    sp.temp = {
      x: x, unidad: '°C', series: [
        { tipo: 'banda', nombre: 'Rango máx.', bajo: D.map(function (d) { return d.rTx ? d.rTx[0] : null; }), alto: D.map(function (d) { return d.rTx ? d.rTx[1] : null; }), color: 'rgba(143,19,28,.14)', leyenda: false },
        { tipo: 'banda', nombre: 'Rango mín.', bajo: D.map(function (d) { return d.rTn ? d.rTn[0] : null; }), alto: D.map(function (d) { return d.rTn ? d.rTn[1] : null; }), color: 'rgba(91,91,95,.16)', leyenda: false },
        { tipo: 'linea', nombre: 'Máxima', valores: D.map(function (d) { return d.tmax; }), color: BORDO },
        { tipo: 'linea', nombre: 'Mínima', valores: D.map(function (d) { return d.tmin; }), color: GRIS }
      ]
    };
    if (Rr.hayNormales) {
      sp.temp.series.push({ tipo: 'linea', nombre: 'Máx. normal', valores: D.map(function (d) { return d.nTx; }), color: BORDO, punteada: true, ancho: 1.5 });
      sp.temp.series.push({ tipo: 'linea', nombre: 'Mín. normal', valores: D.map(function (d) { return d.nTn; }), color: GRIS, punteada: true, ancho: 1.5 });
    }
    sp.lluvia = { x: x, unidad: 'mm', yMin: 0, series: [{ tipo: 'barra', nombre: 'Lluvia', valores: D.map(function (d) { return d.lluvia; }), rango: D.map(function (d) { return d.rLl; }), color: LLUVIA }] };
    sp.prob = { x: x, unidad: '%', yMin: 0, yMax: 100, series: [{ tipo: 'barra', nombre: 'Probabilidad', valores: D.map(function (d) { return d.prob == null ? null : Math.round(d.prob * 100); }), color: LLUVIA }] };
    var items = [{ nombre: 'Consenso', valor: Rr.res.ll7, color: BORDO }];
    Rr.comp.forEach(function (c) { if (c.ll7 != null) items.push({ nombre: c.nombre, valor: c.ll7, color: GRIS }); });
    sp.acumF = { tipo: 'barrasH', unidad: 'mm', items: items, ref: Rr.res.nl7, refNombre: 'Normal' };
    // Acumulado desde hace 30 días
    var xs = [], obsA = [], proA = [], norA = [], ao = 0, an = 0;
    Rr.pasado.forEach(function (p) { ao += p.ll || 0; an += p.nl || 0; xs.push(diaCorto(p.f)); obsA.push(r1(ao)); proA.push(null); norA.push(Rr.hayNormales ? r1(an) : null); });
    proA[proA.length - 1] = r1(ao);
    var ap = ao;
    Rr.dias.slice(0, 14).forEach(function (d) { ap += d.lluvia || 0; an += d.nLl || 0; xs.push(cap(diaCorto(d.f))); obsA.push(null); proA.push(r1(ap)); norA.push(Rr.hayNormales ? r1(an) : null); });
    sp.acum30 = {
      x: xs, unidad: 'mm', yMin: 0, marcaX: Rr.pasado.length - 0.5, marcaTxt: 'hoy', series: [
        { tipo: 'linea', nombre: 'Llovió', valores: obsA, color: BORDO },
        { tipo: 'linea', nombre: 'Pronóstico', valores: proA, color: LLUVIA },
        { tipo: 'linea', nombre: 'Normal', valores: norA, color: GRIS, punteada: true, ancho: 1.5 }
      ]
    };
    return sp;
  }
  var DESTINOS = { temp: 'g-temp', lluvia: 'g-lluvia', prob: 'g-prob', acumF: 'g-acum-fuentes', acum30: 'g-acum-30' };
  function dibujarTodos(Rr) {
    var sp = specsDe(Rr);
    Object.keys(DESTINOS).forEach(function (k) {
      var cont = $(DESTINOS[k]);
      if (sp[k].tipo === 'barrasH') cont.style.height = Math.max(160, 40 + sp[k].items.length * 26) + 'px';
      var canvas = cont.querySelector('canvas');
      if (!canvas) { canvas = document.createElement('canvas'); cont.appendChild(canvas); conectarHover(canvas); }
      graficos[k] = { canvas: canvas, spec: sp[k] };
      dibujar(canvas, sp[k], { ancho: cont.clientWidth, alto: cont.clientHeight });
    });
  }

  function pasoLindo(rango, n) {
    var bruto = rango / n, p = Math.pow(10, Math.floor(Math.log10(bruto))), f = bruto / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }

  function dibujar(canvas, sp, op) {
    var W = Math.max(260, op.ancho || 600), H = Math.max(140, op.alto || 240), e = op.escala || window.devicePixelRatio || 1;
    canvas.width = Math.round(W * e); canvas.height = Math.round(H * e);
    var c = canvas.getContext('2d');
    c.setTransform(e, 0, 0, e, 0, 0);
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    var fs = op.letra || (W < 420 ? 10 : 11);
    c.font = fs + 'px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif';
    c.textBaseline = 'middle';
    if (sp.tipo === 'barrasH') return dibujarBarrasH(canvas, c, sp, W, H, fs, op);

    // Leyenda arriba
    var ley = sp.series.filter(function (s) { return s.leyenda !== false; }), lx = 0, ly = 8, filasLey = 1;
    if (ley.length > 1) {
      ley.forEach(function (s) {
        var w = 22 + c.measureText(s.nombre).width + 14;
        if (lx + w > W - 4 && lx > 0) { lx = 0; ly += fs + 6; filasLey++; }
        if (s.tipo === 'barra') { c.fillStyle = s.color; c.fillRect(lx + 4, ly - 4, 10, 8); }
        else { c.strokeStyle = s.color; c.lineWidth = s.ancho || 2; c.setLineDash(s.punteada ? [2, 3] : []); c.beginPath(); c.moveTo(lx + 2, ly); c.lineTo(lx + 18, ly); c.stroke(); c.setLineDash([]); }
        c.fillStyle = GRIS; c.textAlign = 'left'; c.fillText(s.nombre, lx + 22, ly);
        lx += w;
      });
    }
    var top = (ley.length > 1 ? 8 + filasLey * (fs + 6) : 6) + fs + 6;

    // Escala Y
    var vals = [];
    sp.series.forEach(function (s) {
      (s.valores || []).forEach(function (v) { if (v != null) vals.push(v); });
      (s.bajo || []).forEach(function (v) { if (v != null) vals.push(v); });
      (s.alto || []).forEach(function (v) { if (v != null) vals.push(v); });
      (s.rango || []).forEach(function (r) { if (r) vals.push(r[1]); });
    });
    var mn = sp.yMin != null ? sp.yMin : Math.min.apply(null, vals.length ? vals : [0]);
    var mx = sp.yMax != null ? sp.yMax : Math.max.apply(null, vals.length ? vals : [1]);
    if (mx - mn < 1e-9) mx = mn + (sp.unidad === 'mm' ? 10 : 1);
    if (sp.unidad === 'mm' && mx < 10) mx = 10;
    var paso = pasoLindo(mx - mn, 4);
    var y0 = sp.yMin != null ? sp.yMin : Math.floor(mn / paso) * paso, y1 = sp.yMax != null ? sp.yMax : Math.ceil(mx / paso) * paso;
    var etiqY = []; for (var t = y0; t <= y1 + 1e-9; t += paso) etiqY.push(Math.round(t * 100) / 100);
    var izq = 8 + Math.max.apply(null, etiqY.map(function (v) { return c.measureText(num(v, paso < 1 ? 1 : 0)).width; })) + 6;
    var der = 8, abajo = fs + 12, alto = H - top - abajo, ancho = W - izq - der;
    var Y = function (v) { return top + alto - (v - y0) / (y1 - y0) * alto; };
    var n = sp.x.length, bw = ancho / n, X = function (i) { return izq + (i + 0.5) * bw; };

    // Grilla y ejes
    c.textAlign = 'right';
    etiqY.forEach(function (v) {
      var y = Math.round(Y(v)) + 0.5;
      c.strokeStyle = v === 0 ? '#c9c9cc' : '#ececed'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(izq, y); c.lineTo(W - der, y); c.stroke();
      c.fillStyle = GRIS; c.fillText(num(v, paso < 1 ? 1 : 0), izq - 6, y);
    });
    c.fillStyle = GRIS; c.textAlign = 'left'; c.fillText(sp.unidad, 2, top - fs);
    // Etiquetas X sin pisarse
    var anchoEt = Math.max.apply(null, sp.x.map(function (s) { return c.measureText(s).width; })) + 8;
    var cada = Math.max(1, Math.ceil(anchoEt / bw));
    c.textAlign = 'center'; c.fillStyle = GRIS;
    sp.x.forEach(function (s, i) { if (i % cada === 0) c.fillText(s, X(i), H - abajo / 2 + 1); });
    if (sp.marcaX != null) {
      var xm = izq + (sp.marcaX + 0.5) * bw;
      c.strokeStyle = '#9a9a9e'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(xm, top); c.lineTo(xm, top + alto); c.stroke(); c.setLineDash([]);
      c.fillStyle = GRIS; c.textAlign = 'left'; c.fillText(sp.marcaTxt || '', xm + 4, top + 6);
    }

    // Series
    sp.series.forEach(function (s) {
      if (s.tipo === 'banda') {
        c.fillStyle = s.color;
        var tramo = [];
        var pintar = function () {
          if (tramo.length < 2) { tramo = []; return; }
          c.beginPath();
          tramo.forEach(function (i, k) { var y = Y(s.alto[i]); if (k) c.lineTo(X(i), y); else c.moveTo(X(i), y); });
          tramo.slice().reverse().forEach(function (i) { c.lineTo(X(i), Y(s.bajo[i])); });
          c.closePath(); c.fill(); tramo = [];
        };
        for (var i = 0; i < n; i++) { if (s.bajo[i] != null && s.alto[i] != null) tramo.push(i); else pintar(); }
        pintar();
      }
    });
    sp.series.forEach(function (s) {
      if (s.tipo !== 'barra') return;
      var bwid = Math.max(3, Math.min(bw * 0.62, 26));
      s.valores.forEach(function (v, i) {
        if (v == null) return;
        var x = X(i) - bwid / 2, yv = Y(Math.max(v, y0)), yb = Y(Math.max(y0, 0));
        var h = Math.max(0, yb - yv);
        c.fillStyle = s.color;
        if (op.hover === i) c.globalAlpha = 0.75;
        if (h > 0.5) {
          var rr = Math.min(4, bwid / 2, h);
          c.beginPath(); c.moveTo(x, yb); c.lineTo(x, yv + rr); c.quadraticCurveTo(x, yv, x + rr, yv); c.lineTo(x + bwid - rr, yv);
          c.quadraticCurveTo(x + bwid, yv, x + bwid, yv + rr); c.lineTo(x + bwid, yb); c.closePath(); c.fill();
        }
        c.globalAlpha = 1;
        if (s.rango && s.rango[i] && s.rango[i][1] > s.rango[i][0]) {
          c.strokeStyle = '#1d4a78'; c.lineWidth = 1.5;
          var ya = Y(s.rango[i][1]), yz = Y(Math.max(y0, s.rango[i][0]));
          c.beginPath(); c.moveTo(X(i), ya); c.lineTo(X(i), yz); c.moveTo(X(i) - 4, ya); c.lineTo(X(i) + 4, ya); c.stroke();
        }
      });
    });
    sp.series.forEach(function (s) {
      if (s.tipo !== 'linea') return;
      c.strokeStyle = s.color; c.lineWidth = s.ancho || 2; c.lineJoin = 'round'; c.lineCap = 'round';
      c.setLineDash(s.punteada ? [2, 4] : []);
      c.beginPath();
      var abierto = false;
      s.valores.forEach(function (v, i) {
        if (v == null) { abierto = false; return; }
        if (abierto) c.lineTo(X(i), Y(v)); else { c.moveTo(X(i), Y(v)); abierto = true; }
      });
      c.stroke(); c.setLineDash([]);
    });
    // Cruz de lectura
    if (op.hover != null && op.hover >= 0 && op.hover < n) {
      var xh = Math.round(X(op.hover)) + 0.5;
      c.strokeStyle = 'rgba(34,34,38,.35)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(xh, top); c.lineTo(xh, top + alto); c.stroke();
      sp.series.forEach(function (s) {
        if (s.tipo !== 'linea' || s.valores[op.hover] == null || s.punteada) return;
        c.fillStyle = s.color; c.strokeStyle = '#fff'; c.lineWidth = 2;
        c.beginPath(); c.arc(X(op.hover), Y(s.valores[op.hover]), 4, 0, Math.PI * 2); c.fill(); c.stroke();
      });
    }
    canvas._geo = { izq: izq, bw: bw, n: n, tipo: 'x' };
  }

  function dibujarBarrasH(canvas, c, sp, W, H, fs, op) {
    var items = sp.items, n = items.length;
    var izq = 8 + Math.max.apply(null, items.map(function (it) { return c.measureText(it.nombre).width; })) + 8;
    var der = 54, top = 8, abajo = sp.ref != null ? fs + 12 : 6;
    var alto = H - top - abajo, fila = alto / n, bh = Math.min(16, fila * 0.62);
    var mx = Math.max.apply(null, items.map(function (it) { return it.valor || 0; }).concat([sp.ref || 0, 5]));
    var Xv = function (v) { return izq + (v / mx) * (W - izq - der); };
    items.forEach(function (it, i) {
      var yc = top + (i + 0.5) * fila;
      c.fillStyle = GRIS; c.textAlign = 'right'; c.fillText(it.nombre, izq - 8, yc);
      var w = Math.max(0, Xv(it.valor || 0) - izq);
      c.fillStyle = it.color; if (op.hover === i) c.globalAlpha = 0.75;
      if (w > 0.5) {
        var rr = Math.min(4, bh / 2, w);
        c.beginPath(); c.moveTo(izq, yc - bh / 2); c.lineTo(izq + w - rr, yc - bh / 2); c.quadraticCurveTo(izq + w, yc - bh / 2, izq + w, yc - bh / 2 + rr);
        c.lineTo(izq + w, yc + bh / 2 - rr); c.quadraticCurveTo(izq + w, yc + bh / 2, izq + w - rr, yc + bh / 2); c.lineTo(izq, yc + bh / 2); c.closePath(); c.fill();
      }
      c.globalAlpha = 1;
      c.fillStyle = '#222226'; c.textAlign = 'left'; c.fillText(num(it.valor) + ' mm', izq + w + 6, yc);
    });
    if (sp.ref != null) {
      var xr = Math.round(Xv(sp.ref)) + 0.5;
      c.strokeStyle = GRIS; c.setLineDash([3, 3]); c.lineWidth = 1;
      c.beginPath(); c.moveTo(xr, top); c.lineTo(xr, top + alto); c.stroke(); c.setLineDash([]);
      c.fillStyle = GRIS; c.textAlign = 'center'; c.fillText(sp.refNombre + ': ' + num(sp.ref) + ' mm', clamp(xr, izq + 40, W - 50), H - abajo / 2);
    }
    canvas._geo = { tipo: 'y', top: top, fila: fila, n: n };
  }

  function conectarHover(canvas) {
    var tip = $('tooltip');
    var mover = function (ev) {
      var k = Object.keys(graficos).filter(function (x) { return graficos[x].canvas === canvas; })[0];
      if (!k || !canvas._geo) return;
      var g = graficos[k], geo = canvas._geo, rect = canvas.getBoundingClientRect();
      var px = ev.clientX - rect.left, py = ev.clientY - rect.top, i, html;
      if (geo.tipo === 'x') {
        i = Math.floor((px - geo.izq) / geo.bw);
        if (i < 0 || i >= geo.n) return ocultar();
        html = '<div class="tt-t">' + esc(g.spec.x[i]) + '</div>';
        g.spec.series.forEach(function (s) {
          if (s.tipo === 'banda') {
            if (s.bajo[i] != null) html += '<div class="tt-f"><span>' + esc(s.nombre) + ':</span> <b>' + num(s.bajo[i]) + ' a ' + num(s.alto[i]) + '</b></div>';
            return;
          }
          var v = s.valores[i];
          if (v == null) return;
          html += '<div class="tt-f"><i style="background:' + s.color + '"></i><b>' + num(v, s.tipo === 'barra' && g.spec.unidad === 'mm' && v < 10 && v > 0 ? 1 : 0) + ' ' + esc(g.spec.unidad) + '</b> <span>' + esc(s.nombre) + '</span></div>';
          if (s.rango && s.rango[i]) html += '<div class="tt-f"><span>Rango probable:</span> <b>' + num(s.rango[i][0]) + ' a ' + num(s.rango[i][1]) + ' mm</b></div>';
        });
      } else {
        i = Math.floor((py - geo.top) / geo.fila);
        if (i < 0 || i >= geo.n) return ocultar();
        var it = g.spec.items[i];
        html = '<div class="tt-f"><i style="background:' + it.color + '"></i><b>' + num(it.valor) + ' mm</b> <span>' + esc(it.nombre) + '</span></div>';
      }
      tip.innerHTML = html; tip.hidden = false;
      var tw = tip.offsetWidth, th = tip.offsetHeight;
      var x = ev.clientX + 14, y = ev.clientY - th - 10;
      if (x + tw > window.innerWidth - 8) x = ev.clientX - tw - 14;
      if (y < 8) y = ev.clientY + 16;
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
      if (g.hover !== i) { g.hover = i; dibujar(canvas, g.spec, { ancho: canvas.parentNode.clientWidth, alto: canvas.parentNode.clientHeight, hover: i }); }
    };
    var ocultar = function () {
      tip.hidden = true;
      var k = Object.keys(graficos).filter(function (x) { return graficos[x].canvas === canvas; })[0];
      if (k && graficos[k].hover != null) { graficos[k].hover = null; dibujar(canvas, graficos[k].spec, { ancho: canvas.parentNode.clientWidth, alto: canvas.parentNode.clientHeight }); }
    };
    canvas.addEventListener('pointermove', mover);
    canvas.addEventListener('pointerdown', mover);
    canvas.addEventListener('pointerleave', ocultar);
  }

  var timerResize;
  window.addEventListener('resize', function () {
    clearTimeout(timerResize);
    timerResize = setTimeout(function () {
      Object.keys(graficos).forEach(function (k) { var g = graficos[k]; dibujar(g.canvas, g.spec, { ancho: g.canvas.parentNode.clientWidth, alto: g.canvas.parentNode.clientHeight }); });
    }, 150);
  });

  // ---------------------------------------------------------------------------
  // Fuentes: modelos y páginas
  // ---------------------------------------------------------------------------
  function mostrarFuentes() {
    $('lista-modelos').innerHTML = MODELOS.map(function (m) {
      var activo = modeloActivo(m.id);
      return '<div class="fuente' + (activo ? '' : ' inactiva') + '"><div class="f-nombre"><b>' + esc(m.nombre) + ' <small>· ' + esc(m.origen) + '</small></b><small>' + esc(m.desc) + ' Peso base ' + num(m.peso, 1) + '.</small></div>' +
        '<label class="check"><input type="checkbox" data-modelo="' + m.id + '"' + (activo ? ' checked' : '') + '> Usar</label></div>';
    }).join('');
    var man = manualLugar(), hoy = hoyISO();
    $('lista-paginas').innerHTML = cfg.paginas.length ? cfg.paginas.map(function (p) {
      var vals = man[p.id] || {}, fut = Object.keys(vals).filter(function (f) { return f >= hoy; }).length;
      return '<div class="fuente' + (p.activa === false ? ' inactiva' : '') + '"><div class="f-nombre"><b>' + esc(p.nombre) + '</b><small>' +
        (fut ? fut + ' día(s) cargado(s) desde hoy' : 'Sin valores cargados para los próximos días') + ' · confianza ' + esc(p.confianza) + '</small></div>' +
        '<div class="f-acciones">' + (p.url ? '<a class="boton boton-chico" href="' + esc(p.url) + '" target="_blank" rel="noopener">Abrir página</a>' : '') +
        '<button type="button" class="boton boton-chico boton-primario" data-valores="' + p.id + '">Cargar valores</button>' +
        '<button type="button" class="boton boton-chico" data-editar="' + p.id + '">Editar</button>' +
        '<label class="check"><input type="checkbox" data-activa="' + p.id + '"' + (p.activa === false ? '' : ' checked') + '> Usar</label>' +
        '<button type="button" class="boton boton-chico boton-texto" data-quitar="' + p.id + '">Quitar</button></div></div>';
    }).join('') : '<p class="ayuda">Todavía no agregaste páginas. Abajo están las que recomiendo.</p>';

    $('tabla-sugeridas').innerHTML = '<thead><tr><th>Página</th><th>Confianza</th><th>Para qué sirve</th><th></th></tr></thead><tbody>' +
      SUGERIDAS.map(function (s, i) {
        var ya = cfg.paginas.some(function (p) { return p.nombre === s.nombre; });
        return '<tr><td class="izq">' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.nombre) + '</a>' : esc(s.nombre)) + '</td><td>' + htmlConf(s.confianza) + '</td><td class="izq">' + esc(s.nota) + '</td><td>' +
          (s.url && s.confianza !== 'baja' ? (ya ? '<small>Agregada</small>' : '<button type="button" class="boton boton-chico" data-sugerida="' + i + '">Agregar</button>') : '') + '</td></tr>';
      }).join('') + '</tbody>';
  }

  var paginaEditando = null;
  function abrirDialogoPagina(p) {
    paginaEditando = p || null;
    var f = $('form-pagina');
    $('dlg-pagina-titulo').textContent = p ? 'Editar página' : 'Agregar una página';
    f.nombre.value = p ? p.nombre : ''; f.url.value = p ? p.url || '' : ''; f.confianza.value = p ? p.confianza : 'media';
    $('dlg-pagina').showModal();
  }

  var paginaValores = null;
  function abrirValores(id) {
    var p = cfg.paginas.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    paginaValores = p;
    var vals = manualLugar()[id] || {}, hoy = hoyISO();
    $('dlg-valores-titulo').textContent = 'Valores de ' + p.nombre + ' para ' + lugar().nombre;
    $('dlg-valores-ayuda').innerHTML = (p.url ? 'Abrí <a href="' + esc(p.url) + '" target="_blank" rel="noopener">la página</a> y ' : '') + 'copiá lo que dice para cada día. Podés dejar casillas vacías.';
    var h = '<thead><tr><th>Día</th><th>Mín °C</th><th>Máx °C</th><th>Lluvia mm</th><th>Prob. %</th></tr></thead><tbody>';
    for (var i = 0; i < 10; i++) {
      var f = sumarDias(hoy, i), v = vals[f] || {};
      var inp = function (campo) { return '<td><input type="number" step="0.1" inputmode="decimal" data-f="' + f + '" data-c="' + campo + '" value="' + (v[campo] == null ? '' : v[campo]) + '"></td>'; };
      h += '<tr><td>' + esc(cap(diaCorto(f))) + '</td>' + inp('tmin') + inp('tmax') + inp('lluvia') + inp('prob') + '</tr>';
    }
    $('tabla-valores').innerHTML = h + '</tbody>';
    $('dlg-valores').showModal();
  }
  function guardarValores() {
    var man = manualLugar(), o = man[paginaValores.id] || {}, hoy = hoyISO();
    Object.keys(o).forEach(function (f) { if (f < sumarDias(hoy, -40)) delete o[f]; });
    $('tabla-valores').querySelectorAll('input').forEach(function (inp) {
      var f = inp.dataset.f, c = inp.dataset.c, v = inp.value.trim().replace(',', '.');
      var d = o[f] || (o[f] = {});
      if (v === '' || isNaN(v)) delete d[c]; else d[c] = Number(v);
      if (!Object.keys(d).length) delete o[f];
    });
    man[paginaValores.id] = o;
    guardarManualLugar(man);
    toast('Valores de ' + paginaValores.nombre + ' guardados.');
    mostrarFuentes(); analizarYMostrar();
  }

  // ---------------------------------------------------------------------------
  // Excel (se lee en el navegador, no se sube a ningún servidor)
  // ---------------------------------------------------------------------------
  function leerExcel(archivo) {
    return new Promise(function (ok, mal) {
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var wb = XLSX.read(new Uint8Array(fr.result), { type: 'array', cellDates: true });
          ok(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }));
        } catch (e) { mal(e); }
      };
      fr.onerror = function () { mal(fr.error); };
      fr.readAsArrayBuffer(archivo);
    });
  }
  function normal(t) { return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }
  function fechaExcel(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) { var d = new Date(v.getTime() + 12 * 3600e3); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    if (typeof v === 'number') { var p = XLSX.SSF.parse_date_code(v); return p ? p.y + '-' + String(p.m).padStart(2, '0') + '-' + String(p.d).padStart(2, '0') : null; }
    var s = String(v).trim(), m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) { var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
    return null;
  }
  function numExcel(v) { if (v == null || v === '') return null; var n = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? null : n; }
  function buscarEncabezado(filas, requisitos) {
    for (var i = 0; i < Math.min(filas.length, 15); i++) {
      var cab = (filas[i] || []).map(normal), idx = {};
      Object.keys(requisitos).forEach(function (k) { idx[k] = cab.findIndex(function (c) { return requisitos[k].test(c); }); });
      if (idx.fecha >= 0) return { fila: i, idx: idx };
    }
    return null;
  }

  function importarLluvias(archivo) {
    leerExcel(archivo).then(function (filas) {
      var e = buscarEncabezado(filas, { fecha: /fecha|dia/, mm: /lluv|mm|precip|agua/ });
      if (!e || e.idx.mm < 0) { alert('No encontré las columnas. La planilla necesita una columna «Fecha» y otra «Lluvia mm».'); return; }
      var reg = registrosLugar(), n = 0;
      filas.slice(e.fila + 1).forEach(function (f) {
        var fe = fechaExcel(f[e.idx.fecha]), mm = numExcel(f[e.idx.mm]);
        if (fe && mm != null && mm >= 0) { reg[fe] = mm; n++; }
      });
      guardarRegistrosLugar(reg);
      toast(n ? 'Se cargaron ' + n + ' registros de lluvia.' : 'No se encontraron lluvias en el archivo.');
      analizarYMostrar(); mostrarRegistros();
    }).catch(function (err) { alert('No se pudo leer el archivo: ' + err.message); });
  }

  function importarPronosticos(archivo) {
    leerExcel(archivo).then(function (filas) {
      var e = buscarEncabezado(filas, { fecha: /fecha|dia/, fuente: /fuente|pagina|sitio/, tmin: /min/, tmax: /max/, lluvia: /lluv|mm|precip/, prob: /prob/ });
      if (!e || e.idx.fuente < 0) { alert('No encontré las columnas. La planilla necesita: Fecha, Fuente, Mínima, Máxima, Lluvia mm y (opcional) Probabilidad %.'); return; }
      var man = manualLugar(), n = 0, nuevas = 0;
      filas.slice(e.fila + 1).forEach(function (f) {
        var fe = fechaExcel(f[e.idx.fecha]), nom = String(f[e.idx.fuente] || '').trim();
        if (!fe || !nom) return;
        var p = cfg.paginas.filter(function (x) { return normal(x.nombre) === normal(nom); })[0];
        if (!p) { p = { id: uid(), nombre: nom, url: '', confianza: 'media', activa: true }; cfg.paginas.push(p); nuevas++; }
        var o = man[p.id] || (man[p.id] = {}), d = o[fe] || (o[fe] = {});
        ['tmin', 'tmax', 'lluvia', 'prob'].forEach(function (c) { if (e.idx[c] >= 0) { var v = numExcel(f[e.idx[c]]); if (v != null) d[c] = v; } });
        n++;
      });
      guardarCfg(); guardarManualLugar(man);
      toast('Se cargaron ' + n + ' filas' + (nuevas ? ' y ' + nuevas + ' página(s) nueva(s)' : '') + '.');
      mostrarFuentes(); analizarYMostrar();
    }).catch(function (err) { alert('No se pudo leer el archivo: ' + err.message); });
  }

  function bajarPlantilla(tipo) {
    var hoy = hoyISO(), filas;
    if (tipo === 'lluvias') filas = [['Fecha', 'Lluvia mm'], [fechaTxt(sumarDias(hoy, -2)), 12], [fechaTxt(sumarDias(hoy, -1)), 3.5]];
    else {
      filas = [['Fecha', 'Fuente', 'Mínima', 'Máxima', 'Lluvia mm', 'Probabilidad %']];
      for (var i = 0; i < 3; i++) filas.push([fechaTxt(sumarDias(hoy, i)), 'SMN', '', '', '', '']);
    }
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), tipo === 'lluvias' ? 'Lluvias' : 'Pronósticos');
    XLSX.writeFile(wb, tipo === 'lluvias' ? 'Planilla lluvias MORERO.xlsx' : 'Planilla pronósticos MORERO.xlsx');
  }

  function descargarExcel() {
    if (!R) return;
    var wb = XLSX.utils.book_new(), Rr = R;
    var cons = [['Día', 'Fecha', 'Mínima °C', 'Máxima °C', 'Lluvia mm', 'Lluvia mín. probable', 'Lluvia máx. probable', 'Prob. lluvia %', 'Ráfagas km/h', 'Evapotranspiración mm', 'Confianza', 'Fuentes', 'Mín. normal', 'Máx. normal', 'Avisos', 'Cielo', 'Viento máx. km/h', 'Viento desde']];
    Rr.dias.forEach(function (d) {
      cons.push([cap(diaLargo(d.f)), fechaTxt(d.f), d.tmin, d.tmax, d.lluvia, d.rLl ? d.rLl[0] : null, d.rLl ? d.rLl[1] : null, d.prob == null ? null : Math.round(d.prob * 100), d.rafaga, d.et0, d.conf, d.n, d.nTn, d.nTx, d.avisos.map(function (a) { return a.t; }).join(', '), CIELO[tipoCielo(d)].txt, d.viento, rumbo(d.dir)]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cons), 'Consenso');
    [['Lluvia', 2], ['Máxima', 0], ['Mínima', 1]].forEach(function (par) {
      var filas = [['Fuente'].concat(Rr.dias.map(function (d) { return fechaTxt(d.f); }))];
      Rr.comp.forEach(function (c) { filas.push([c.nombre].concat(Rr.dias.map(function (d) { return c.v[d.f] ? c.v[d.f][par[1]] : null; }))); });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), par[0] + ' por fuente');
    });
    var tx = [['Pronóstico del climatólogo — ' + Rr.lugar.nombre + ' — ' + Rr.emitido], []];
    Rr.texto.forEach(function (s) { tx.push([s.titulo]); (s.parrafos || []).concat(s.lista || []).forEach(function (p) { tx.push([p]); }); tx.push([]); });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tx), 'Informe');
    XLSX.writeFile(wb, 'Pronóstico ' + Rr.lugar.nombre.split('(')[0].trim() + ' ' + Rr.hoy + '.xlsx');
  }

  // ---------------------------------------------------------------------------
  // Informes guardados
  // ---------------------------------------------------------------------------
  function informes() { return leer(K.informes, []); }
  function guardarInforme(Rr, silencioso) {
    var lista = informes().filter(function (x) { return x.id !== Rr.id; });
    lista.unshift(Rr);
    while (lista.length > 30) lista.pop();
    while (!escribir(K.informes, lista) && lista.length > 1) lista.pop();
    mostrarInformes();
    if (!silencioso) toast('✓ Informe guardado' + (window.MoreroNube && window.MoreroNube.conectado() ? ' (se copia a la nube).' : '. Entrá a la nube para tener copia ahí.'));
  }
  function mostrarInformes() {
    var lista = informes();
    $('lista-informes').innerHTML = lista.length ? lista.map(function (x) {
      return '<div class="item"><span><b>' + esc(x.lugar.nombre) + '</b> · ' + esc(x.emitido) + ' · ' + num(x.res.ll7) + ' mm en 7 días</span><span class="botones">' +
        '<button type="button" class="boton boton-chico" data-pdf-inf="' + x.id + '">PDF</button>' +
        '<button type="button" class="boton boton-chico" data-ver-inf="' + x.id + '">Ver</button>' +
        '<button type="button" class="boton boton-chico boton-texto" data-borrar-inf="' + x.id + '">Borrar</button></span></div>';
    }).join('') : '<p class="ayuda">Todavía no hay informes guardados.</p>';
  }

  // ---------------------------------------------------------------------------
  // PDF
  // ---------------------------------------------------------------------------
  var logoCache;
  function cargarLogo() {
    if (logoCache !== undefined) return Promise.resolve(logoCache);
    return fetch('logo-morero.png').then(function (r) { if (!r.ok) throw new Error(); return r.blob(); }).then(function (b) {
      return new Promise(function (ok) {
        var fr = new FileReader();
        fr.onload = function () { var im = new Image(); im.onload = function () { ok({ url: fr.result, w: im.naturalWidth, h: im.naturalHeight }); }; im.onerror = function () { ok(null); }; im.src = fr.result; };
        fr.readAsDataURL(b);
      });
    }).catch(function () { return null; }).then(function (l) { logoCache = l; return l; });
  }
  // Helvetica del PDF no tiene algunos símbolos: se reemplazan.
  function pdfTxt(t) { return String(t == null ? '' : t).replace(/[≥]/g, '>=').replace(/[≤]/g, '<=').replace(/[✓]/g, '').replace(/[▲]/g, '+').replace(/[▼]/g, '-').replace(/[⚠]/g, '!').replace(/[–]/g, '-'); }
  function imagenGrafico(spec, wmm, hmm) {
    var cv = document.createElement('canvas');
    var anchoPx = 760, altoPx = Math.round(anchoPx * hmm / wmm);
    dibujar(cv, spec, { ancho: anchoPx, alto: altoPx, escala: 2.5, letra: 13 });
    return cv.toDataURL('image/png');
  }

  function generarPDF(Rr) {
    if (!Rr) { toast('Todavía no hay pronóstico para descargar.'); return; }
    if (!window.jspdf) { alert('No se pudo cargar el generador de PDF.'); return; }
    cargarLogo().then(function (logo) {
      var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
      var W = 210, H = 297, mx = 14, y = 14, anchoUtil = W - 2 * mx;
      var BOR = [143, 19, 28], GR = [91, 91, 95];
      function encabezado(soloDibujo) {
        var hl = 16;
        if (logo) { var wl = hl * logo.w / logo.h; doc.addImage(logo.url, 'PNG', mx, 10, wl, hl); }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor.apply(doc, BOR);
        doc.text('Pronóstico del clima', W - mx, 15, { align: 'right' });
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor.apply(doc, GR);
        doc.text(pdfTxt(Rr.lugar.nombre), W - mx, 20.5, { align: 'right' });
        doc.text('Emitido: ' + Rr.emitido, W - mx, 25, { align: 'right' });
        doc.setDrawColor.apply(doc, BOR); doc.setLineWidth(0.8); doc.line(mx, 29, W - mx, 29);
        if (!soloDibujo) y = 35;
      }
      function espacio(h) { if (y + h > H - 16) { doc.addPage(); encabezado(); } }
      function titulo(t, h) {
        espacio(12 + (h || 0));
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor.apply(doc, BOR);
        doc.text(pdfTxt(t), mx, y); y += 6;
      }
      function parrafo(t, sangria) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(34, 34, 38);
        var lineas = doc.splitTextToSize(pdfTxt(t), anchoUtil - (sangria || 0));
        lineas.forEach(function (l, i) {
          espacio(5);
          if (sangria && i === 0) { doc.setFillColor.apply(doc, BOR); doc.circle(mx + 1.5, y - 1.1, 0.8, 'F'); }
          doc.text(l, mx + (sangria || 0), y); y += 4.3;
        });
        y += 1.2;
      }
      function grafico(spec, tit, h) {
        espacio(h + 9);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(34, 34, 38);
        doc.text(pdfTxt(tit), mx, y); y += 2;
        doc.addImage(imagenGrafico(spec, anchoUtil, h), 'PNG', mx, y, anchoUtil, h);
        y += h + 6;
      }
      var tabla = function (head, body, opciones) {
        espacio(Math.min(12 + body.length * 5, 70));
        var pagIni = doc.internal.getCurrentPageInfo().pageNumber;
        doc.autoTable(Object.assign({
          startY: y, head: [head], body: body, margin: { left: mx, right: mx, top: 35, bottom: 16 },
          styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.3, textColor: [34, 34, 38], lineColor: [230, 230, 232], lineWidth: 0.1, halign: 'right' },
          headStyles: { fillColor: BOR, textColor: 255, fontStyle: 'bold', halign: 'center' },
          alternateRowStyles: { fillColor: [248, 248, 249] },
          columnStyles: { 0: { halign: 'left' } },
          didDrawPage: function () { if (doc.internal.getCurrentPageInfo().pageNumber !== pagIni) encabezado(true); }
        }, opciones || {}));
        y = doc.lastAutoTable.finalY + 6;
      };

      encabezado();
      // Indicadores
      var S = Rr.res;
      var tiles = [
        ['Lluvia 7 días', num(S.ll7) + ' mm', S.nl7 != null ? 'Normal ' + num(S.nl7) + ' mm' : ''],
        ['Lluvia 14 días', num(S.ll14) + ' mm', S.nl14 != null ? 'Normal ' + num(S.nl14) + ' mm' : ''],
        ['Máx. promedio', num(S.tx7) + ' °C', S.ntx7 != null ? 'Normal ' + num(S.ntx7) + ' °C' : ''],
        ['Mín. promedio', num(S.tn7) + ' °C', S.ntn7 != null ? 'Normal ' + num(S.ntn7) + ' °C' : ''],
        ['Últimos 30 días', num(S.ll30) + ' mm', S.nl30 != null ? 'Normal ' + num(S.nl30) + ' mm' : '']
      ];
      var tw = (anchoUtil - 4 * 3) / 5;
      tiles.forEach(function (t, i) {
        var x = mx + i * (tw + 3);
        doc.setDrawColor(214, 214, 217); doc.setLineWidth(0.2); doc.roundedRect(x, y, tw, 17, 1.5, 1.5);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, GR); doc.text(t[0], x + 2.5, y + 4.5);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(34, 34, 38); doc.text(t[1], x + 2.5, y + 10.5);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor.apply(doc, GR); doc.text(t[2], x + 2.5, y + 14.8);
      });
      y += 22;
      // Próximos 7 días con íconos
      (function () {
        var D7 = Rr.dias.slice(0, 7), cw = (anchoUtil - 6 * 2) / 7, ch = 41;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(34, 34, 38);
        doc.text('Próximos 7 días', mx, y + 1); y += 3.5;
        D7.forEach(function (d, i) {
          var x = mx + i * (cw + 2), xc = x + cw / 2, k = tipoCielo(d);
          if (i === 0) { doc.setFillColor(247, 232, 233); doc.setDrawColor.apply(doc, BOR); } else { doc.setFillColor(255, 255, 255); doc.setDrawColor(214, 214, 217); }
          doc.setLineWidth(0.2); doc.roundedRect(x, y, cw, ch, 1.5, 1.5, 'FD');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(34, 34, 38);
          doc.text(pdfTxt(etiquetaDia(d.f, i)), xc, y + 4.3, { align: 'center' });
          doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor.apply(doc, GR);
          doc.text(fechaCorta(d.f), xc, y + 7.6, { align: 'center' });
          iconoPDF(doc, k, xc, y + 13.2, 1.35);
          doc.setFontSize(6.3); doc.setTextColor.apply(doc, GR);
          doc.text(pdfTxt(CIELO[k].txt), xc, y + 21.6, { align: 'center' });
          if (hayLluvia(d)) {
            doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(47, 111, 176);
            doc.text(pct(d.prob) + ' · ' + num(d.lluvia, d.lluvia > 0 && d.lluvia < 10 ? 1 : 0) + ' mm', xc, y + 25.8, { align: 'center' });
          } else { doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(150, 150, 155); doc.text('Sin lluvia', xc, y + 25.8, { align: 'center' }); }
          doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
          var tMax = num(d.tmax) + '°', tMin = ' / ' + num(d.tmin) + '°', wMax = doc.getTextWidth(tMax);
          doc.setFont('helvetica', 'normal'); var wMin = doc.getTextWidth(tMin); var x0 = xc - (wMax + wMin) / 2;
          doc.setFont('helvetica', 'bold'); doc.setTextColor(181, 32, 40); doc.text(tMax, x0, y + 31);
          doc.setFont('helvetica', 'normal'); doc.setTextColor(47, 111, 176); doc.text(tMin, x0 + wMax, y + 31);
          doc.setFontSize(6.5); doc.setTextColor.apply(doc, GR);
          doc.text((d.dir != null ? rumbo(d.dir) + ' ' : '') + num(d.viento) + '-' + num(d.rafaga) + ' km/h', xc, y + 35.5, { align: 'center' });
          if (d.avisos && d.avisos.length) { doc.setFont('helvetica', 'bold'); doc.setFontSize(6); doc.setTextColor.apply(doc, BOR); doc.text(pdfTxt('! ' + d.avisos[0].t), xc, y + 39, { align: 'center', maxWidth: cw - 1.5 }); }
        });
        y += ch + 6;
      })();
      if (Rr.avisos.length) {
        doc.setFillColor(247, 232, 233); doc.setDrawColor.apply(doc, BOR);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
        var txtAv = doc.splitTextToSize('Avisos: ' + Rr.avisos.map(function (a) { return a.t; }).join(' · '), anchoUtil - 6);
        doc.roundedRect(mx, y, anchoUtil, txtAv.length * 4.2 + 3.5, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor.apply(doc, BOR);
        doc.text(txtAv.map(pdfTxt), mx + 3, y + 4.8); y += txtAv.length * 4.2 + 8;
      }
      // Texto del climatólogo
      Rr.texto.forEach(function (s) {
        titulo(s.titulo);
        (s.parrafos || []).forEach(function (p) { parrafo(p); });
        (s.lista || []).forEach(function (p) { parrafo(p, 4); });
      });

      // Día por día
      doc.addPage(); encabezado();
      titulo('Pronóstico día por día (consenso)');
      tabla(['Día', 'Mín °C', 'Máx °C', 'Lluvia mm', 'Rango mm', 'Prob.', 'Ráfagas', 'Confianza', 'Avisos'],
        Rr.dias.map(function (d) {
          return [cap(diaCorto(d.f)), num(d.tmin), num(d.tmax), num(d.lluvia, d.lluvia > 0 && d.lluvia < 10 ? 1 : 0), d.rLl && d.rLl[1] >= 0.5 ? num(d.rLl[0]) + '-' + num(d.rLl[1]) : '-', pct(d.prob), num(d.rafaga), d.conf, pdfTxt(d.avisos.map(function (a) { return a.t; }).join(', '))];
        }), {
          columnStyles: { 0: { halign: 'left' }, 8: { halign: 'left', cellWidth: 38 } },
          didParseCell: function (c) {
            if (c.section === 'body' && c.column.index === 7) {
              c.cell.styles.fontStyle = 'bold'; c.cell.styles.halign = 'center';
              c.cell.styles.textColor = c.cell.raw === 'alta' ? [23, 104, 58] : c.cell.raw === 'media' ? [122, 79, 16] : BOR;
            }
          }
        });
      var sp = specsDe(Rr);
      grafico(sp.temp, 'Temperaturas (°C): consenso, rango entre fuentes y normal', 62);
      grafico(sp.lluvia, 'Lluvia diaria (mm) y rango probable', 52);
      grafico(sp.prob, 'Probabilidad de lluvia de 1 mm o más (%)', 42);

      // Comparación
      titulo('Comparación entre pronósticos: lluvia (mm)', 30);
      var fechas = Rr.dias.slice(0, 10).map(function (d) { return d.f; });
      tabla(['Fuente'].concat(fechas.map(function (f) { return cap(diaCorto(f)); })).concat(['7 días']),
        [['Consenso'].concat(Rr.dias.slice(0, 10).map(function (d) { return num(d.lluvia, d.lluvia > 0 && d.lluvia < 10 ? 1 : 0); })).concat([num(S.ll7)])].concat(
          Rr.comp.map(function (c) { return [pdfTxt(c.nombre)].concat(fechas.map(function (f) { return c.v[f] && c.v[f][2] != null ? num(c.v[f][2], c.v[f][2] > 0 && c.v[f][2] < 10 ? 1 : 0) : '-'; })).concat([c.ll7 != null ? num(c.ll7) : '-']); })),
        { styles: { fontSize: 7.5, cellPadding: 1.1, halign: 'right', lineColor: [230, 230, 232], lineWidth: 0.1, textColor: [34, 34, 38] }, didParseCell: function (c) { if (c.section === 'body' && c.row.index === 0) { c.cell.styles.fontStyle = 'bold'; c.cell.styles.fillColor = [247, 232, 233]; } } });
      titulo('Temperatura máxima por fuente (°C)', 30);
      tabla(['Fuente'].concat(fechas.map(function (f) { return cap(diaCorto(f)); })),
        [['Consenso'].concat(Rr.dias.slice(0, 10).map(function (d) { return num(d.tmax); }))].concat(
          Rr.comp.map(function (c) { return [pdfTxt(c.nombre)].concat(fechas.map(function (f) { return c.v[f] && c.v[f][0] != null ? num(c.v[f][0]) : '-'; })); })),
        { styles: { fontSize: 7.5, cellPadding: 1.1, halign: 'right', lineColor: [230, 230, 232], lineWidth: 0.1, textColor: [34, 34, 38] }, didParseCell: function (c) { if (c.section === 'body' && c.row.index === 0) { c.cell.styles.fontStyle = 'bold'; c.cell.styles.fillColor = [247, 232, 233]; } } });
      grafico(sp.acumF, 'Lluvia acumulada próximos 7 días según cada fuente (mm)', Math.max(30, 10 + sp.acumF.items.length * 6));
      titulo('Fuentes usadas', 30);
      tabla(['Fuente', 'Origen', 'Alcance', 'Lluvia 7 días', 'Peso'], Rr.comp.map(function (c) {
        return [pdfTxt(c.nombre), pdfTxt(c.origen), c.alcance + ' días', c.ll7 != null ? num(c.ll7) + ' mm' : (c.dias7 ? num(c.ll7parcial) + ' mm (' + c.dias7 + ' d)' : '-'), num(c.peso, 2)];
      }), { columnStyles: { 0: { halign: 'left' }, 1: { halign: 'left' } } });

      // Pulverización
      titulo('Ventanas para pulverizar (sí: apta · ~: con cuidado · no: no conviene)', 30);
      var horas = []; for (var hh = 6; hh <= 21; hh++) horas.push(String(hh));
      tabla(['Día'].concat(horas), Rr.pulv.map(function (fila) {
        return [cap(diaCorto(fila.f))].concat(fila.h.map(function (c) { return !c ? '' : c.c === 'o' ? 'sí' : c.c === 'c' ? '~' : c.c === 'p' ? '' : 'no'; }));
      }), {
        styles: { fontSize: 7.5, cellPadding: 1, halign: 'center', lineColor: [255, 255, 255], lineWidth: 0.4, textColor: [34, 34, 38] },
        didParseCell: function (c) {
          if (c.section !== 'body' || c.column.index === 0) return;
          var v = c.cell.raw;
          c.cell.styles.fillColor = v === 'sí' ? [226, 243, 232] : v === '~' ? [253, 243, 220] : v === 'no' ? [238, 238, 239] : [255, 255, 255];
          c.cell.styles.textColor = v === 'sí' ? [23, 104, 58] : v === '~' ? [122, 79, 16] : [138, 138, 142];
          c.cell.styles.fontStyle = 'bold';
        }
      });
      var vent = resumenVentanas(Rr.pulv);
      parrafo(vent.length ? 'Mejores momentos: ' + vent.join('; ') + '.' : 'No hay bloques de 3 horas seguidas con buenas condiciones.');

      // Lluvias 30 días
      titulo('Lluvias: últimos 30 días y próximos 14', 60);
      grafico(sp.acum30, 'Lluvia acumulada desde hace 30 días (mm): llovió, pronóstico y normal', 55);

      // Nota final
      titulo('Cómo se armó este pronóstico');
      parrafo('Se compararon los modelos globales ' + Rr.comp.filter(function (c) { return c.tipo === 'modelo'; }).map(function (c) { return c.nombre; }).join(', ') +
        (Rr.comp.some(function (c) { return c.tipo === 'pagina'; }) ? ' y las páginas ' + Rr.comp.filter(function (c) { return c.tipo === 'pagina'; }).map(function (c) { return c.nombre; }).join(', ') : '') +
        '. Las temperaturas son el promedio ponderado de las fuentes (el ECMWF y los modelos que más aciertan en la zona pesan más); la lluvia es la mediana ponderada, ' +
        'y la probabilidad combina cuántas fuentes dan lluvia con ' + (Rr.hayEns ? Rr.nEns + ' corridas de ensamble (ECMWF y GFS)' : 'el acuerdo entre modelos') + '. ' +
        'Las normales son 1991-2020 (ERA5). Datos: Open-Meteo (CC BY 4.0). Ante alertas, consultar siempre al SMN.');

      // Pie en todas las hojas
      var tot = doc.internal.getNumberOfPages();
      for (var p = 1; p <= tot; p++) {
        doc.setPage(p);
        doc.setDrawColor(214, 214, 217); doc.setLineWidth(0.2); doc.line(mx, H - 12, W - mx, H - 12);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, GR);
        doc.text('MORERO Semillas y Cereales S.A. · Pronóstico elaborado con modelos meteorológicos internacionales', mx, H - 8);
        doc.text('Hoja ' + p + ' de ' + tot, W - mx, H - 8, { align: 'right' });
      }
      doc.save('Pronóstico ' + Rr.lugar.nombre.split('(')[0].trim() + ' ' + Rr.hoy + '.pdf');
      toast('✓ PDF descargado.');
    });
  }

  // ---------------------------------------------------------------------------
  // WhatsApp
  // ---------------------------------------------------------------------------
  function textoWhatsApp(Rr) {
    var t = '*Pronóstico del clima — ' + Rr.lugar.nombre + '*\n' + Rr.emitido + '\n\n';
    t += 'Lluvia 7 días: ' + num(Rr.res.ll7) + ' mm' + (Rr.res.nl7 != null ? ' (normal ' + num(Rr.res.nl7) + ')' : '') + ' · Máx. prom. ' + num(Rr.res.tx7) + ' °C · Mín. prom. ' + num(Rr.res.tn7) + ' °C\n';
    if (Rr.avisos.length) t += '⚠ ' + Rr.avisos.map(function (a) { return a.t; }).join(' · ') + '\n';
    t += '\n*Próximos 7 días*\n';
    Rr.dias.slice(0, 7).forEach(function (d, i) {
      var k = tipoCielo(d);
      t += CIELO[k].emoji + ' ' + etiquetaDia(d.f, i) + ' ' + fechaCorta(d.f) + ': ' + num(d.tmax) + '° / ' + num(d.tmin) + '°' +
        (hayLluvia(d) ? ' · 💧 ' + pct(d.prob) + ', ' + num(d.lluvia, d.lluvia > 0 && d.lluvia < 10 ? 1 : 0) + ' mm' : ' · sin lluvia') + '\n';
    });
    Rr.texto.forEach(function (s) {
      t += '\n*' + s.titulo + '*\n';
      (s.parrafos || []).forEach(function (p) { t += p + '\n'; });
      (s.lista || []).forEach(function (p) { t += '• ' + p + '\n'; });
    });
    t += '\n_MORERO Semillas y Cereales S.A._';
    return t;
  }
  function copiar(t) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t);
    var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } finally { ta.remove(); }
    return Promise.resolve();
  }

  // ---------------------------------------------------------------------------
  // Lugares
  // ---------------------------------------------------------------------------
  function mostrarLugares() {
    $('lugar-select').innerHTML = cfg.lugares.map(function (l, i) { return '<option value="' + i + '"' + (i === cfg.lugarIdx ? ' selected' : '') + '>' + esc(l.nombre) + '</option>'; }).join('');
    $('btn-borrar-lugar').hidden = cfg.lugares.length < 2;
  }
  function elegirLugar(l) {
    var i = cfg.lugares.findIndex(function (x) { return Math.abs(x.lat - l.lat) < 0.01 && Math.abs(x.lon - l.lon) < 0.01; });
    if (i < 0) { cfg.lugares.push(l); i = cfg.lugares.length - 1; }
    cfg.lugarIdx = i; guardarCfg();
    mostrarLugares(); mostrarFuentes(); cargar();
  }
  function buscarLugar() {
    var q = $('lugar-buscar').value.trim(), ul = $('lugar-resultados');
    if (q.length < 2) return;
    ul.hidden = false; ul.innerHTML = '<li class="r-vacio">Buscando…</li>';
    getJSON('https://geocoding-api.open-meteo.com/v1/search?' + qs({ name: q, count: 8, language: 'es', format: 'json' })).then(function (j) {
      var r = (j.results || []).sort(function (a, b) { return (b.country_code === 'AR') - (a.country_code === 'AR'); });
      ul.innerHTML = r.length ? r.map(function (x, i) {
        return '<li class="r-item" data-i="' + i + '"><span>' + esc(x.name) + '</span><small>' + esc([x.admin2, x.admin1, x.country].filter(Boolean).join(', ')) + '</small></li>';
      }).join('') : '<li class="r-vacio">No se encontró. Probá con otro nombre.</li>';
      ul.onclick = function (e) {
        var li = e.target.closest('[data-i]'); if (!li) return;
        var x = r[+li.dataset.i];
        ul.hidden = true; $('lugar-buscar').value = '';
        elegirLugar({ nombre: x.name + (x.admin1 ? ' (' + x.admin1 + ')' : ''), lat: Math.round(x.latitude * 1000) / 1000, lon: Math.round(x.longitude * 1000) / 1000 });
      };
    }).catch(function () { ul.innerHTML = '<li class="r-vacio">No se pudo buscar (sin conexión).</li>'; });
  }

  // ---------------------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------------------
  function init() {
    mostrarLugares(); mostrarFuentes(); mostrarInformes();
    $('reg-fecha').value = sumarDias(hoyISO(), -1);
    $('reg-fecha').max = hoyISO();

    $('lugar-select').addEventListener('change', function () { cfg.lugarIdx = +this.value; guardarCfg(); mostrarLugares(); mostrarFuentes(); cargar(); });
    $('btn-buscar-lugar').addEventListener('click', buscarLugar);
    $('lugar-buscar').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); buscarLugar(); } });
    $('btn-actualizar').addEventListener('click', cargar);
    $('btn-borrar-lugar').addEventListener('click', function () {
      if (cfg.lugares.length < 2 || !confirm('¿Quitar «' + lugar().nombre + '» de la lista de lugares?')) return;
      cfg.lugares.splice(cfg.lugarIdx, 1); cfg.lugarIdx = 0; guardarCfg(); mostrarLugares(); mostrarFuentes(); cargar();
    });
    $('btn-mi-ubicacion').addEventListener('click', function () {
      if (!navigator.geolocation) { toast('Este equipo no permite saber la ubicación.'); return; }
      toast('Buscando tu ubicación…');
      navigator.geolocation.getCurrentPosition(function (p) {
        var nombre = prompt('¿Qué nombre le ponemos a este lugar?', 'Mi campo');
        if (nombre === null) return;
        elegirLugar({ nombre: nombre.trim() || 'Mi ubicación', lat: Math.round(p.coords.latitude * 1000) / 1000, lon: Math.round(p.coords.longitude * 1000) / 1000 });
      }, function () { toast('No se pudo obtener la ubicación (hay que dar permiso).'); }, { enableHighAccuracy: false, timeout: 15000 });
    });

    $('btn-pdf').addEventListener('click', function () { if (!R) return toast('Todavía no hay pronóstico.'); guardarInforme(R, true); generarPDF(R); });
    $('btn-guardar-informe').addEventListener('click', function () { if (!R) return toast('Todavía no hay pronóstico.'); guardarInforme(R); });
    $('btn-whatsapp').addEventListener('click', function () {
      if (!R) return toast('Todavía no hay pronóstico.');
      copiar(textoWhatsApp(R)).then(function () { toast('✓ Texto copiado. Pegalo en WhatsApp.'); }, function () { toast('No se pudo copiar.'); });
    });
    $('btn-excel').addEventListener('click', function () { if (!R) return toast('Todavía no hay pronóstico.'); descargarExcel(); });
    $('comp-variable').addEventListener('change', function () { if (R) mostrarComparacion(R); });
    $('tabla-pulverizar').addEventListener('click', detallePulv);

    // Registros de lluvia
    $('btn-reg-agregar').addEventListener('click', function () {
      var f = $('reg-fecha').value, mm = numExcel($('reg-mm').value);
      if (!f || mm == null || mm < 0) { toast('Poné la fecha y los milímetros.'); return; }
      var reg = registrosLugar(); reg[f] = mm; guardarRegistrosLugar(reg);
      $('reg-mm').value = ''; toast('Lluvia del ' + fechaTxt(f) + ' guardada.');
      mostrarRegistros(); analizarYMostrar();
    });
    $('lista-registros').addEventListener('click', function (e) {
      var b = e.target.closest('[data-borrar-reg]'); if (!b) return;
      var reg = registrosLugar(); delete reg[b.dataset.borrarReg]; guardarRegistrosLugar(reg); mostrarRegistros(); analizarYMostrar();
    });
    $('archivo-lluvias').addEventListener('change', function () { if (this.files[0]) importarLluvias(this.files[0]); this.value = ''; });
    $('archivo-pronosticos').addEventListener('change', function () { if (this.files[0]) importarPronosticos(this.files[0]); this.value = ''; });
    $('btn-plantilla-lluvias').addEventListener('click', function () { bajarPlantilla('lluvias'); });
    $('btn-plantilla-pronosticos').addEventListener('click', function () { bajarPlantilla('pronosticos'); });

    // Fuentes
    $('lista-modelos').addEventListener('change', function (e) {
      var c = e.target.closest('[data-modelo]'); if (!c) return;
      cfg.modelos[c.dataset.modelo] = c.checked; guardarCfg(); mostrarFuentes(); cargar();
    });
    $('lista-paginas').addEventListener('change', function (e) {
      var c = e.target.closest('[data-activa]'); if (!c) return;
      var p = cfg.paginas.filter(function (x) { return x.id === c.dataset.activa; })[0];
      if (p) { p.activa = c.checked; guardarCfg(); mostrarFuentes(); analizarYMostrar(); }
    });
    $('lista-paginas').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.valores) abrirValores(b.dataset.valores);
      if (b.dataset.editar) abrirDialogoPagina(cfg.paginas.filter(function (x) { return x.id === b.dataset.editar; })[0]);
      if (b.dataset.quitar) {
        var p = cfg.paginas.filter(function (x) { return x.id === b.dataset.quitar; })[0];
        if (!p || !confirm('¿Quitar la página «' + p.nombre + '» y sus valores cargados?')) return;
        cfg.paginas = cfg.paginas.filter(function (x) { return x !== p; }); guardarCfg();
        var m = leer(K.manual, {}); Object.keys(m).forEach(function (k) { delete m[k][p.id]; }); escribir(K.manual, m);
        mostrarFuentes(); analizarYMostrar();
      }
    });
    $('btn-agregar-pagina').addEventListener('click', function () { abrirDialogoPagina(null); });
    $('tabla-sugeridas').addEventListener('click', function (e) {
      var b = e.target.closest('[data-sugerida]'); if (!b) return;
      var s = SUGERIDAS[+b.dataset.sugerida];
      cfg.paginas.push({ id: uid(), nombre: s.nombre, url: s.url, confianza: s.confianza, activa: true }); guardarCfg();
      mostrarFuentes(); toast('Agregada. Tocá «Cargar valores» para copiar su pronóstico.');
    });
    $('form-pagina').addEventListener('submit', function () {
      var f = this, nombre = f.nombre.value.trim();
      if (!nombre) return;
      if (paginaEditando) { paginaEditando.nombre = nombre; paginaEditando.url = f.url.value.trim(); paginaEditando.confianza = f.confianza.value; }
      else cfg.paginas.push({ id: uid(), nombre: nombre, url: f.url.value.trim(), confianza: f.confianza.value, activa: true });
      guardarCfg(); mostrarFuentes(); analizarYMostrar();
    });
    $('form-valores').addEventListener('submit', guardarValores);
    $('btn-valores-borrar').addEventListener('click', function () { $('tabla-valores').querySelectorAll('input').forEach(function (i) { i.value = ''; }); });
    document.querySelectorAll('[data-cerrar]').forEach(function (b) { b.addEventListener('click', function () { b.closest('dialog').close(); }); });

    // Informes y copias
    $('lista-informes').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var id = b.dataset.pdfInf || b.dataset.verInf || b.dataset.borrarInf;
      var inf = informes().filter(function (x) { return x.id === id; })[0];
      if (!inf) return;
      if (b.dataset.pdfInf) generarPDF(inf);
      if (b.dataset.verInf) { R = inf; mostrar(inf); $('estado-carga').innerHTML = 'Mostrando el informe guardado del <strong>' + esc(inf.emitido) + '</strong>. Tocá «Actualizar pronóstico» para volver al de hoy.'; window.scrollTo({ top: 0, behavior: 'smooth' }); }
      if (b.dataset.borrarInf && confirm('¿Borrar el informe del ' + inf.emitido + '?')) { escribir(K.informes, informes().filter(function (x) { return x.id !== id; })); mostrarInformes(); }
    });
    var nube = function (accion) {
      if (!window.MoreroNube) { toast('La nube no está disponible en este momento. Usá «Bajar copia a mi PC».'); return false; }
      window.MoreroNube[accion](); return true;
    };
    $('btn-nube').addEventListener('click', function () { nube('abrirPanel'); });
    $('btn-copia').addEventListener('click', function () {
      if (window.MoreroNube) return nube('bajarCopia');
      var d = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf('clima.') === 0) d[k] = localStorage.getItem(k); }
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ tipo: 'copia-morero', app: 'clima', fecha: new Date().toISOString(), contenido: d })], { type: 'application/json' }));
      a.download = 'Copia Clima MORERO ' + hoyISO() + '.json'; document.body.appendChild(a); a.click(); a.remove();
    });
    $('btn-restaurar').addEventListener('click', function () { nube('restaurarCopia'); });

    cargar();
    cargarLluviaReal();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

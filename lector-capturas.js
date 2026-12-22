/* Lector de capturas de pantalla de pronósticos.
 * Recibe las palabras que encontró el lector de texto (OCR) con su posición
 * y arma, para cada día, mínima, máxima, lluvia y probabilidad.
 * No sube nada a ningún servidor: todo corre en el navegador.
 */
(function (raiz) {
  'use strict';

  var DIAS = { // índice de getDay()
    dom: 0, domingo: 0, sun: 0, sunday: 0,
    lun: 1, lunes: 1, mon: 1, monday: 1,
    mar: 2, martes: 2, tue: 2, tues: 2, tuesday: 2,
    mie: 3, miercoles: 3, wed: 3, wednesday: 3,
    jue: 4, jueves: 4, thu: 4, thur: 4, thurs: 4, thursday: 4,
    vie: 5, viernes: 5, fri: 5, friday: 5,
    sab: 6, sabado: 6, sat: 6, saturday: 6
  };
  var MESES = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };

  function limpiar(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/^[^a-z0-9\-]+/, '').replace(/[^a-z0-9%]+$/, '');
  }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function fecha(s) { return new Date(s + 'T12:00:00Z'); }
  function sumar(s, n) { var d = fecha(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
  function mediana(a) { if (!a.length) return 0; var b = a.slice().sort(function (x, y) { return x - y; }); return b[Math.floor(b.length / 2)]; }

  // Qué página es, según el nombre o la dirección que tiene cargada.
  function sitioDe(texto) {
    var t = String(texto || '').toLowerCase();
    var s = ['wunderground', 'meteored', 'tiempo.com', 'freemeteo', 'weather.com', 'accuweather', 'windguru', 'infoclima', 'windy', 'meteoblue'];
    for (var i = 0; i < s.length; i++) if (t.indexOf(s[i]) >= 0) return s[i] === 'tiempo.com' ? 'meteored' : s[i];
    if (/weather channel/.test(t)) return 'weather.com';
    return '';
  }

  // ---------------------------------------------------------------------------
  // 1. Encontrar los días (las "anclas")
  // ---------------------------------------------------------------------------
  function buscarDias(P, sitio) {
    var anclas = [];
    var usados = {};
    var mesPrimero = sitio === 'wunderground' || sitio === 'accuweather';
    P.forEach(function (p, i) {
      var t = p.l;
      var a = null;
      if (t === 'hoy' || t === 'today') a = { off: 0 };
      else if (t === 'manana' || t === 'man' || t === 'tomorrow') a = { off: 1 };
      else if (DIAS.hasOwnProperty(t)) a = { dow: DIAS[t] };
      else {
        var m = /^(\d{1,2})\/(\d{1,2})$/.exec(t);
        if (m) {
          var x = +m[1], y = +m[2];
          if (x > 12 || (!mesPrimero && y <= 12)) a = { dia: x, mes: y }; else a = { dia: y, mes: x };
          if (a.dia > 31 || a.mes > 12) a = null;
        }
      }
      if (!a) return;
      a.i = i; a.p = p;
      anclas.push(a);
    });
    // Unir el nombre del día con el número que tiene al lado o abajo.
    var unidas = [];
    anclas.forEach(function (a) {
      if (usados[a.i]) return;
      var p = a.p, h = p.h;
      var r = { x: p.cx, y: p.cy, x0: p.x0, y0: p.y0, h: h, partes: [a.i] };
      ['off', 'dow', 'dia', 'mes'].forEach(function (k) { if (a[k] != null) r[k] = a[k]; });
      usados[a.i] = 1;
      if (r.dia == null && r.off == null) {
        // número del día: a la derecha en el mismo renglón o justo abajo
        var mejor = null, md = 1e9;
        for (var j = 0; j < P.length; j++) {
          if (j === a.i || usados[j]) continue;
          var q = P[j], n = null, mes = null;
          var mm = /^(\d{1,2})(?:\/(\d{1,2}))?$/.exec(q.l);
          if (mm) { n = +mm[1]; if (mm[2]) { var u = +mm[1], v = +mm[2]; if (mesPrimero && v <= 31 && u <= 12) { n = v; mes = u; } else { n = u; mes = v; } } }
          if (n == null || n < 1 || n > 31) continue;
          var dx = q.x0 - p.x1, dy = q.cy - p.cy, d;
          if (Math.abs(dy) < h * 0.6 && dx > -h * 0.3 && dx < h * 2.5) d = dx;
          else if (dy > h * 0.5 && dy < h * 3 && Math.abs(q.cx - p.cx) < h * 2.5) d = h * 3 + dy + Math.abs(q.cx - p.cx);
          else continue;
          // el número de día suele ir seguido del mes ("13 Dic") o de nada
          var sig = P[j + 1];
          if (sig && Math.abs(sig.cy - q.cy) < h * 0.6 && /^(mm|%|km|mph)/.test(sig.l)) continue;
          if (d < md) { md = d; mejor = { j: j, n: n, mes: mes }; }
        }
        if (mejor) { r.dia = mejor.n; if (mejor.mes) r.mes = mejor.mes; usados[mejor.j] = 1; r.partes.push(mejor.j); }
      }
      unidas.push(r);
    });
    // Fechas sueltas tipo "13 Dic" sin nombre de día (Meteored muestra las dos cosas)
    P.forEach(function (p, i) {
      if (usados[i]) return;
      var n = /^(\d{1,2})$/.exec(p.l), s = P[i + 1];
      if (!n || !s || !MESES[s.l.slice(0, 3)] || Math.abs(s.cy - p.cy) > p.h * 0.6) return;
      // ¿está justo debajo de un nombre de día ya encontrado? entonces es su número
      var cerca = unidas.filter(function (u) { return u.dia == null && p.cy > u.y && p.cy - u.y < p.h * 3 && Math.abs(p.cx - u.x) < p.h * 4; })[0];
      if (cerca) { cerca.dia = +n[1]; cerca.mes = MESES[s.l.slice(0, 3)]; return; }
      unidas.push({ x: (p.cx + s.cx) / 2, y: p.cy, x0: p.x0, y0: p.y0, h: p.h, dia: +n[1], mes: MESES[s.l.slice(0, 3)], partes: [i, i + 1] });
    });
    return unidas;
  }

  // Pasa cada día encontrado a una fecha real cercana a hoy.
  function ponerFechas(lista, hoy) {
    var desde = sumar(hoy, -2), hasta = sumar(hoy, 17);
    var cand = function (a) {
      var r = [];
      if (a.off != null) return [sumar(hoy, a.off)];
      for (var f = desde; f <= hasta; f = sumar(f, 1)) {
        var d = fecha(f);
        if (a.dow != null && d.getUTCDay() !== a.dow) continue;
        if (a.dia != null && d.getUTCDate() !== a.dia) continue;
        if (a.mes != null && d.getUTCMonth() + 1 !== a.mes) continue;
        r.push(f);
      }
      return r;
    };
    lista.forEach(function (a) { a.cand = cand(a); });
    return lista.filter(function (a) { return a.cand.length; });
  }

  // De todos los días encontrados, quedarse con la fila o la columna principal.
  function elegirEstructura(anclas) {
    if (anclas.length < 2) return null;
    var hm = mediana(anclas.map(function (a) { return a.h; }));
    var grupos = function (clave, tol) {
      var g = [];
      anclas.slice().sort(function (a, b) { return a[clave] - b[clave]; }).forEach(function (a) {
        var u = g[g.length - 1];
        if (u && Math.abs(a[clave] - u.ref) <= tol) u.items.push(a); else g.push({ ref: a[clave], items: [a] });
      });
      return g;
    };
    // horizontal: los días están en el mismo renglón (o en dos renglones pegados: nombre y fecha)
    var hor = grupos('y', hm * 1.6).sort(function (a, b) { return b.items.length - a.items.length; })[0];
    // vertical: los días están uno debajo del otro, alineados a la izquierda
    var ver = grupos('x0', hm * 2.5).sort(function (a, b) { return b.items.length - a.items.length; })[0];
    var tipo, items;
    if (ver && ver.items.length >= Math.max(2, hor ? hor.items.length : 0)) { tipo = 'v'; items = ver.items; }
    else { tipo = 'h'; items = hor.items; }
    if (items.length < 2) return null;
    items.sort(function (a, b) { return tipo === 'h' ? a.x - b.x : a.y - b.y; });
    // Asignar fechas en orden: cada día después del anterior.
    var prev = null, out = [];
    items.forEach(function (a) {
      var f = a.cand.filter(function (c) { return !prev || c > prev; })[0];
      if (!f) return;
      if (out.length && out[out.length - 1].f === f) return;
      a.f = f; prev = f; out.push(a);
    });
    return out.length >= 2 ? { tipo: tipo, dias: out, h: hm } : null;
  }

  // ---------------------------------------------------------------------------
  // 2. Clasificar los números
  // ---------------------------------------------------------------------------
  var UNIDAD_VIENTO = /^(km\/?h|kmh|kmi[th]|kmih|km|mph|nudos|kt|kts)$/;

  function numero(t) {
    var s = String(t).replace(/^[oO](?=$|[\.,]?\d|mm)/, '0').replace(/,/g, '.');
    var m = /-?\d+(?:\.\d+)?/.exec(s);
    return m ? Number(m[0]) : null;
  }

  function clasificar(P, est) {
    var vals = [];
    var viento = {};
    P.forEach(function (p, i) {
      // números de viento: los que están antes de km/h o mph en el mismo renglón
      var crudo = p.l;
      var esUnidad = UNIDAD_VIENTO.test(crudo) || /\d\s*(km|mph|kt)/.test(crudo) || /(km\/?h|kmh|mph)$/.test(crudo);
      if (!esUnidad) return;
      if (/\d/.test(crudo)) viento[i] = 1;
      for (var k = 1; k <= 4; k++) {
        var q = P[i - k];
        if (!q || q.ln !== p.ln || p.x0 - q.x1 > p.h * 4) break;
        if (/^[\-–—]$/.test(q.t) || /^\d/.test(q.l) || /^[\-–—]?\d/.test(q.t)) viento[i - k] = 1; else break;
      }
    });
    P.forEach(function (p, i) {
      if (viento[i] || /^\$/.test(p.t) || (P[i - 1] && P[i - 1].t === '$')) return;
      var t = p.t.replace(/[|]/g, '').replace(/^[\/\\(\[]+/, '').trim();
      var sig = P[i + 1];
      var mismoRenglon = sig && Math.abs(sig.cy - p.cy) < p.h * 0.7 && sig.x0 - p.x1 < p.h * 2;
      // lluvia: "28.66 mm", "1.1mm", "O mm"
      var basura = /^[a-zA-Z]{1,2}(\d+[.,]\d+)\s*mm\.?$/.exec(t);
      if (basura || /^[oO0-9][0-9.,]*\s*mm\.?$/i.test(t) || (/^[oO0-9][0-9.,]*$/.test(t) && mismoRenglon && /^m[mn]/i.test(sig.t))) {
        var v = numero(basura ? basura[1] : t);
        if (v != null && v >= 0 && v < 400) vals.push({ p: p, tipo: 'mm', v: v });
        return;
      }
      if (!/^[\-–]?\d/.test(t)) return;
      // la rayita "|" que separa máxima y mínima a veces se lee como "1"
      if (/^[1lI]$/.test(t) && est.sitio === 'wunderground') return;
      // "13°C" leído como "13”7C": quedarse con el primer número
      var conUnidad = /^(\d{1,3})\D+\d?[cCfF€]$/.exec(t);
      if (conUnidad) { vals.push({ p: p, tipo: 'n', v: +conUnidad[1], suf: '°', crudo: conUnidad[1] + '°' }); return; }
      if (mismoRenglon && /^m[mn]/i.test(sig.t)) return;
      // temperaturas y porcentajes; el "°" a veces se lee como %, ", *, 9, 5, 7...
      var m = /^([\-–]?)(\d{1,3})(?:[.,](\d+))?([^\d]*)$/.exec(t);
      if (!m) {
        // dos temperaturas pegadas: "24”/17”"
        var dos = /^(\d{1,2})\D+(\d{1,2})\D*$/.exec(t);
        if (dos) { vals.push({ p: p, tipo: 'n', v: +dos[1], suf: '°' }); vals.push({ p: p, tipo: 'n', v: +dos[2], suf: '°' }); }
        return;
      }
      if (m[3]) return; // con decimales y sin "mm": no es temperatura ni probabilidad
      var n = Number(m[2]) * (m[1] ? -1 : 1);
      vals.push({ p: p, tipo: 'n', v: n, suf: m[4], pct: m[4] === '%', digitos: m[2] });
    });
    return vals;
  }

  // ---------------------------------------------------------------------------
  // 3. Repartir los números entre los días
  // ---------------------------------------------------------------------------
  function repartir(est, vals) {
    var dias = est.dias, h = est.h;
    var paso = [];
    for (var i = 1; i < dias.length; i++) paso.push(est.tipo === 'h' ? dias[i].x - dias[i - 1].x : dias[i].y - dias[i - 1].y);
    var sep = mediana(paso) || h * 6;
    var porDia = dias.map(function () { return []; });
    vals.forEach(function (v) {
      var p = v.p, mejor = -1, md = 1e9;
      dias.forEach(function (a, k) {
        var d;
        if (est.tipo === 'h') {
          if (p.cy < a.y - h * 0.5 || p.cy > a.y + sep * 2.4) return;
          d = Math.abs(p.cx - a.x);
          if (d > sep * 0.5) return;
        } else {
          if (p.x0 < a.x0 - h * 0.5) return;
          d = Math.abs(p.cy - a.y);
          if (d > sep * 0.55) return;
        }
        if (d < md) { md = d; mejor = k; }
      });
      if (mejor >= 0 && dias[mejor].partes.indexOf(p.i) < 0) porDia[mejor].push(v);
    });
    // Quedarse con los números que forman columnas (o filas) repetidas en varios días:
    // así se descartan publicidades y números sueltos.
    var todos = [];
    porDia.forEach(function (l, k) { l.forEach(function (v) { v.k = k; v.pos = est.tipo === 'h' ? v.p.cy - dias[k].y : v.p.cx; todos.push(v); }); });
    todos.sort(function (a, b) { return a.pos - b.pos; });
    var grupos = [], tol = est.tipo === 'h' ? h * 0.8 : h * 2.2;
    todos.forEach(function (v) {
      var g = grupos[grupos.length - 1];
      if (g && v.pos - g.ult <= tol) { g.items.push(v); g.ult = v.pos; } else grupos.push({ items: [v], ult: v.pos });
    });
    var minimo = Math.max(2, Math.ceil(dias.length * 0.3));
    grupos.forEach(function (g) {
      var ds = {}; g.items.forEach(function (v) { ds[v.k] = 1; });
      if (Object.keys(ds).length < minimo) g.items.forEach(function (v) { v.fuera = 1; });
    });
    // la lluvia aparece sólo los días que llueve: no descartarla por estar sola
    porDia.forEach(function (l) {
      var hayMm = l.some(function (v) { return v.tipo === 'mm'; });
      l.forEach(function (v) { if (v.tipo === 'mm' || (hayMm && v.pct)) v.fuera = 0; });
    });
    porDia = porDia.map(function (l) { return l.filter(function (v) { return !v.fuera; }); });
    return { porDia: porDia, sep: sep };
  }

  function arreglarTemp(v, fahr) {
    // Si sobra un dígito: "34°" leído como "349" (sobra el último)
    // o "/14°" leído como "114”" (sobra el primero, la barra).
    var n = v.v, max = fahr ? 125 : 50;
    if (Math.abs(n) > max && Math.abs(n) < 1000) {
      var d = v.digitos || String(Math.abs(n));
      var sinPrimero = Number(d.slice(1)), primeros = Number(d.slice(0, 2));
      var tieneGrado = v.suf && v.suf !== '%';
      n = d.length === 3 && tieneGrado && d[0] === '1' && sinPrimero <= max ? sinPrimero : primeros;
      if (v.v < 0) n = -n;
    }
    return n;
  }

  // Palabras con posición, agrupadas en renglones y en orden de lectura.
  function prepararPalabras(palabras) {
    var P = palabras.map(function (w, i) {
      var t = String(w.text != null ? w.text : w[0]).trim();
      var b = w.bbox || { x0: w[1], y0: w[2], x1: w[3], y1: w[4] };
      return { i: i, t: t, l: limpiar(t), x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, h: Math.max(4, b.y1 - b.y0) };
    }).filter(function (p) { return p.t; });
    P.sort(function (a, b) { return a.cy - b.cy; });
    var renglones = [];
    P.forEach(function (p) {
      var r = renglones[renglones.length - 1];
      if (r && Math.abs(p.cy - r.cy) < Math.min(p.h, r.h) * 0.55) { r.items.push(p); r.cy = (r.cy * (r.items.length - 1) + p.cy) / r.items.length; }
      else renglones.push({ cy: p.cy, h: p.h, items: [p] });
    });
    P = [];
    renglones.forEach(function (r, n) { r.items.sort(function (a, b) { return a.x0 - b.x0; }).forEach(function (p) { p.ln = n; P.push(p); }); });
    P.forEach(function (p, i) { p.i = i; });
    return P;
  }

  // Valores de un día a partir de sus números (ya clasificados).
  function valoresDia(lista, tipo, sitio, fahr, zona) {
    if (tipo === 'h') lista.sort(function (x, y) { return Math.abs(x.p.cy - y.p.cy) < x.p.h * 0.5 ? x.p.x0 - y.p.x0 : x.p.cy - y.p.cy; });
    else lista.sort(function (x, y) { return x.p.x0 - y.p.x0; });
    var d = {};
    var mm = lista.filter(function (v) { return v.tipo === 'mm'; });
    if (mm.length) d.lluvia = Math.round(mm[0].v * 10) / 10;
    var nums = lista.filter(function (v) { return v.tipo === 'n'; });
    var sinProb = sitio === 'wunderground' || sitio === 'freemeteo';
    if (!sinProb && (nums.length >= 3 || sitio === 'weather.com') && nums[0] && nums[0].pct && nums[0].v <= 100) d.prob = nums.shift().v;
    else if (sitio === 'meteored' || sitio === 'accuweather') {
      var pc = nums.filter(function (v) { return v.pct && v.p.cy < (nums[nums.length - 1] || v).p.cy - v.p.h * 0.5; })[0];
      if (pc) { d.prob = pc.v; nums.splice(nums.indexOf(pc), 1); }
    }
    // En la zona de un solo día: si hay al menos dos números con "°" (o lo que el lector confunde con "°"), usar esos.
    if (zona) {
      var conGrado = nums.filter(function (v) { return /^[°º"”'*%€cCfF]/.test(v.suf || '') && !(v.pct && d.prob === v.v); });
      if (conGrado.length >= 2) nums = conGrado;
    }
    var temps = nums.slice(0, 2).map(function (v) { return arreglarTemp(v, fahr); });
    if (fahr) temps = temps.map(function (t) { return Math.round((t - 32) * 5 / 9 * 10) / 10; });
    temps = temps.filter(function (t) { return t > -20 && t < 50; });
    if (temps.length === 2) { d.tmax = Math.max(temps[0], temps[1]); d.tmin = Math.min(temps[0], temps[1]); }
    else if (temps.length === 1 && tipo === 'h' && sitio !== 'meteored') d.tmax = temps[0];
    return d;
  }

  // Controles finales sobre todos los días juntos.
  function terminar(dias, sitio) {
    var out = {};
    Object.keys(dias).forEach(function (f) { out[f] = Object.assign({}, dias[f]); });
    var fs = Object.keys(out);
    var mx = mediana(fs.map(function (f) { return out[f].tmax; }).filter(function (x) { return x != null; }));
    var mn = mediana(fs.map(function (f) { return out[f].tmin; }).filter(function (x) { return x != null; }));
    fs.forEach(function (f) {
      var d = out[f];
      if (d.tmax == null || fs.length < 4) return;
      if (Math.abs(d.tmax - mx) > 12 || (d.tmin != null && Math.abs(d.tmin - mn) > 12)) { delete d.tmax; delete d.tmin; }
      if (!Object.keys(d).length) delete out[f];
    });
    // Meteored no muestra milímetros los días sin lluvia.
    if (sitio === 'meteored') {
      var conLluvia = Object.keys(out).filter(function (f) { return out[f].lluvia != null; }).length;
      if (conLluvia) Object.keys(out).forEach(function (f) { if (out[f].lluvia == null && out[f].tmax != null) out[f].lluvia = 0; });
    }
    return out;
  }

  function leer(palabras, opciones) {
    opciones = opciones || {};
    var hoy = opciones.hoy || iso(new Date());
    var sitio = opciones.sitio || '';
    var P = prepararPalabras(palabras);
    var texto = P.map(function (p) { return p.l; }).join(' ');
    if (!sitio) sitio = sitioDe(texto);

    var res = { sitio: sitio, dias: {}, crudo: {}, zonas: [], avisos: [] };
    if (sitio === 'windguru') {
      res.avisos.push('Windguru muestra el pronóstico hora por hora: no se puede leer de una captura. Copiá los valores a mano.');
      return res;
    }
    var anclas = ponerFechas(buscarDias(P, sitio), hoy);
    var est = elegirEstructura(anclas);
    if (!est) {
      res.avisos.push('No encontré los días en la imagen. Probá con una captura de la lista de días, con la letra más grande (acercá la página con Ctrl y +).');
      return res;
    }
    res.tipo = est.tipo;
    est.sitio = sitio;
    var vals = clasificar(P, est);
    var rep = repartir(est, vals);
    var fahr = sitio === 'weather.com' && /mph|°f|\bf\b/.test(texto);
    var todos = [];
    rep.porDia.forEach(function (lista) { lista.forEach(function (v) { if (v.tipo === 'n' && !v.pct) todos.push(v.v); }); });
    if (!fahr && /mph/.test(texto) && mediana(todos) > 48) fahr = true;
    res.fahrenheit = fahr;
    if (opciones.debug) res.debug = est.dias.map(function (a, k) { return a.f + ' [' + a.partes.map(function (i) { return P[i].t; }).join(' ') + '] ' + rep.porDia[k].map(function (v) { return v.tipo + ':' + v.p.t; }).join(' '); });

    est.dias.forEach(function (a, k) {
      var d = valoresDia(rep.porDia[k], est.tipo, sitio, fahr);
      if (Object.keys(d).length) res.crudo[a.f] = d;
    });
    res.dias = terminar(res.crudo, sitio);

    // Zonas de cada día, para volver a leerlas más grandes (segunda pasada).
    var h = est.h, sep = rep.sep, finV = 0, finH = 0;
    rep.porDia.forEach(function (l) { l.forEach(function (v) { finV = Math.max(finV, v.p.y1); finH = Math.max(finH, v.p.x1); }); });
    est.dias.forEach(function (a) {
      var z;
      if (est.tipo === 'h') z = { x0: a.x - sep / 2, x1: a.x + sep / 2, y0: a.y0 - h * 0.6, y1: Math.max(finV + h * 1.2, a.y + sep) };
      else z = { x0: a.x0 - h, x1: Math.max(finH + h * 2, a.x0 + h * 20), y0: a.y - sep / 2, y1: a.y + sep / 2 };
      z.f = a.f;
      res.zonas.push(z);
    });
    if (!Object.keys(res.dias).length) res.avisos.push('Encontré los días pero no los números. Probá con una captura más cerca, sin publicidades encima.');
    return res;
  }

  // Lee las palabras de la zona de un solo día (segunda pasada, imagen más grande).
  function leerZona(palabras, opciones) {
    var P = prepararPalabras(palabras);
    // Sacar el nombre del día y su fecha
    var fuera = {};
    P.forEach(function (p, i) {
      var esDia = p.l === 'hoy' || p.l === 'today' || p.l === 'manana' || p.l === 'man' || p.l === 'tomorrow' || DIAS.hasOwnProperty(p.l) || /^\d{1,2}\/\d{1,2}$/.test(p.l);
      var sig = P[i + 1];
      if (esDia) { fuera[i] = 1; if (sig && sig.ln === p.ln && /^\d{1,2}(\/\d{1,2})?$/.test(sig.l)) fuera[i + 1] = 1; }
      if (/^\d{1,2}$/.test(p.l) && sig && sig.ln === p.ln && MESES[sig.l.slice(0, 3)]) { fuera[i] = 1; fuera[i + 1] = 1; }
    });
    var Q = P.filter(function (p, i) { return !fuera[i]; });
    Q.forEach(function (p, i) { p.i = i; });
    var vals = clasificar(Q, { sitio: opciones.sitio, tipo: opciones.tipo });
    return valoresDia(vals, opciones.tipo, opciones.sitio, opciones.fahrenheit, true);
  }

  // Junta la primera lectura con la segunda (la segunda manda cuando leyó algo).
  function combinar(res, segunda) {
    var dias = {};
    Object.keys(res.crudo || {}).forEach(function (f) { dias[f] = Object.assign({}, res.crudo[f]); });
    Object.keys(segunda || {}).forEach(function (f) {
      var d = dias[f] || (dias[f] = {}), s2 = segunda[f];
      // En tarjetas (días uno al lado del otro) la segunda lectura es más confiable; en listas y en Weather Underground, sólo completa lo que faltó.
      var manda = res.tipo === 'h' && res.sitio !== 'wunderground';
      ['tmax', 'tmin', 'lluvia', 'prob'].forEach(function (c) {
        if (s2[c] == null) return;
        // una lluvia exagerada en la segunda lectura suele ser un punto perdido ("14 mm" leído "144mm")
        if (c === 'lluvia' && d[c] != null && s2[c] > 60 && s2[c] > d[c] * 3) return;
        if (manda || d[c] == null) d[c] = s2[c];
      });
      if (s2.tmax != null && s2.tmin == null && d.tmin != null && d.tmin > s2.tmax) delete d.tmin;
    });
    var r = Object.assign({}, res);
    r.dias = terminar(dias, res.sitio);
    return r;
  }

  // De qué página es la captura: se busca la dirección escrita en la barra del navegador
  // (los nombres sueltos no sirven, porque suelen aparecer también en la barra de favoritos).
  var DOMINIOS = [
    [/wunderground\.com/, 'wunderground'], [/accuweather\.com/, 'accuweather'], [/meteored\.(com|ar|mx|cl)/, 'meteored'],
    [/tiempo\.com/, 'meteored'], [/freemeteo\.com/, 'freemeteo'], [/weather\.com/, 'weather.com'], [/windguru\.(cz|net)/, 'windguru'],
    [/infoclima\.com/, 'infoclima'], [/windy\.com/, 'windy'], [/meteoblue\.com/, 'meteoblue'], [/yr\.no/, 'yr'], [/smn\.gob\.ar/, 'smn']
  ];
  function detectarSitio(palabras) {
    var mejor = null;
    palabras.forEach(function (w) {
      var t = String(w.text != null ? w.text : w[0]).toLowerCase(), y = w.bbox ? w.bbox.y0 : w[2];
      for (var i = 0; i < DOMINIOS.length; i++) {
        if (DOMINIOS[i][0].test(t)) { if (!mejor || y < mejor.y) mejor = { sitio: DOMINIOS[i][1], y: y }; break; }
      }
    });
    if (mejor) return mejor.sitio;
    // Sin dirección visible (por ejemplo, captura del celular): el nombre que más se repite,
    // si aparece al menos dos veces (la barra de favoritos lo muestra una sola vez).
    var marcas = { wunderground: /wunderground|underground/, accuweather: /accuweather/, meteored: /meteored/, freemeteo: /freemeteo/,
      'weather.com': /weather\s*channel|weather\.com/, windguru: /windguru/, infoclima: /infoclima/ };
    var texto = palabras.map(function (w) { return String(w.text != null ? w.text : w[0]).toLowerCase(); }).join(' ');
    var cuenta = Object.keys(marcas).map(function (k) { return [k, (texto.match(new RegExp(marcas[k].source, 'g')) || []).length]; })
      .sort(function (a, b) { return b[1] - a[1]; });
    return cuenta[0][1] >= 2 && cuenta[0][1] > cuenta[1][1] ? cuenta[0][0] : '';
  }

  var api = { leer: leer, leerZona: leerZona, combinar: combinar, sitioDe: sitioDe, detectarSitio: detectarSitio };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.LectorCapturas = api;
})(this);

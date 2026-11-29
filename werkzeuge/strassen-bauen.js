// Baut src/daten/strassen.json: Straßen für die Karte, zugeschnitten auf den Ausschnitt aus karte.json und vereinfacht.
// Klassen: 1 Autobahn, 2 Schnellstraße/Fernstraße, 3 Bundes-/Hauptstraße.
// Quelle wählbar:
//   osm  OpenStreetMap über Overpass (highway=motorway|trunk|primary), braucht Netz zu overpass-api.de
//        node werkzeuge/strassen-bauen.js osm <Arbeitsordner für Zwischenstände>
//   ne   Natural Earth ne_10m_roads (gemeinfrei, grob: Autobahnen und wichtige Fernstraßen)
//        curl -o /tmp/geo/ne/ne_10m_roads.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_roads.geojson
//        node werkzeuge/strassen-bauen.js ne /tmp/geo/ne/ne_10m_roads.geojson
// Speicherformat je Linie: [Klasse, Nummer, x0, y0, dx1, dy1, …] in Tausendstel Grad (Länge, Breite), Differenzen ab dem Vorgänger.
'use strict';
const fs = require('fs');
const path = require('path');
const https = require('https');
const [quelle, arg] = process.argv.slice(2);
if (!/^(osm|ne)$/.test(quelle || '') || !arg) { console.error('Aufruf: node strassen-bauen.js osm <Arbeitsordner> | ne <ne_10m_roads.geojson>'); process.exit(1); }
const BOX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'daten', 'karte.json'), 'utf8')).box;
const TOL = { 1: 0.004, 2: 0.004, 3: 0.006 };      // Vereinfachung in Grad je Klasse (etwa 300–450 m)

function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let max = 0, idx = -1;
    const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1e-12;
    for (let i = a + 1; i < b; i++) {
      const t = Math.max(0, Math.min(1, ((pts[i][0] - x1) * dx + (pts[i][1] - y1) * dy) / l2));
      const d = Math.hypot(pts[i][0] - (x1 + t * dx), pts[i][1] - (y1 + t * dy));
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const drin = (c) => c[0] >= BOX[0] && c[0] <= BOX[2] && c[1] >= BOX[1] && c[1] <= BOX[3];
// Linie an der Box teilen (Punkte außerhalb fallen weg)
function teile(l) {
  const out = []; let cur = [];
  l.forEach((c) => { if (drin(c)) cur.push(c); else { if (cur.length > 1) out.push(cur); cur = []; } });
  if (cur.length > 1) out.push(cur);
  return out;
}
// Linien gleicher Klasse und Nummer zusammenhängen, wo Ende und Anfang sich treffen (weniger Startpunkte, kleinere Datei)
function verbinde(linien) {
  const gruppen = {};
  linien.forEach((l) => { const k = l.k + '|' + l.ref; (gruppen[k] = gruppen[k] || []).push(l); });
  const out = [];
  Object.values(gruppen).forEach((g) => {
    const key = (c) => c[0].toFixed(5) + ',' + c[1].toFixed(5);
    const offen = new Set(g.map((_, i) => i));
    const anf = {}, end = {};
    g.forEach((l, i) => { (anf[key(l.p[0])] = anf[key(l.p[0])] || []).push(i); (end[key(l.p[l.p.length - 1])] = end[key(l.p[l.p.length - 1])] || []).push(i); });
    g.forEach((l, i) => {
      if (!offen.has(i)) return; offen.delete(i);
      let p = l.p.slice();
      for (;;) {
        const n = (anf[key(p[p.length - 1])] || []).find((j) => offen.has(j));
        if (n == null) break; offen.delete(n); p = p.concat(g[n].p.slice(1));
      }
      for (;;) {
        const n = (end[key(p[0])] || []).find((j) => offen.has(j));
        if (n == null) break; offen.delete(n); p = g[n].p.slice(0, -1).concat(p);
      }
      out.push({ k: l.k, ref: l.ref, p });
    });
  });
  return out;
}
function kodiere(l) {
  const v = dp(l.p, TOL[l.k]).map((c) => [Math.round(c[0] * 1000), Math.round(c[1] * 1000)]);
  const pts = v.filter((c, i) => i === 0 || c[0] !== v[i - 1][0] || c[1] !== v[i - 1][1]);
  if (pts.length < 2) return null;
  const a = [l.k, l.ref || '', pts[0][0], pts[0][1]];
  for (let i = 1; i < pts.length; i++) a.push(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return a;
}
function schreibe(linien, text) {
  const v = verbinde(linien).map(kodiere).filter(Boolean);
  const daten = { quelle: text, linien: v };
  const ziel = path.join(__dirname, '..', 'src', 'daten', 'strassen.json');
  fs.writeFileSync(ziel, JSON.stringify(daten));
  const n = [1, 2, 3].map((k) => v.filter((l) => l[0] === k).length);
  console.log('strassen.json', fs.statSync(ziel).size, 'Bytes; Linien je Klasse', n.join(' / '));
}

if (quelle === 'ne') {
  const g = JSON.parse(fs.readFileSync(arg, 'utf8'));
  const linien = [];
  g.features.forEach((f) => {
    const p = f.properties; if (p.type === 'Ferry Route') return;
    const k = p.expressway === 1 ? 1 : p.type === 'Major Highway' ? 2 : 3;
    const ls = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    ls.forEach((l) => teile(l).forEach((s) => linien.push({ k, ref: String(p.label || '').trim(), p: s })));
  });
  schreibe(linien, 'Straßen: Natural Earth (gemeinfrei)');
} else {
  // Overpass in Kacheln von 1 × 1 Grad, Zwischenstände im Arbeitsordner (Abbruch und Neustart möglich)
  const holen = (q) => new Promise((ok, nein) => {
    const body = 'data=' + encodeURIComponent(q);
    const req = https.request('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'zenithora-kartenbau' } }, (res) => {
      const teile = []; res.on('data', (d) => teile.push(d)); res.on('end', () => res.statusCode === 200 ? ok(Buffer.concat(teile).toString('utf8')) : nein(new Error('HTTP ' + res.statusCode)));
    });
    req.on('error', nein); req.end(body);
  });
  const KL = { motorway: 1, trunk: 2, primary: 3 };
  (async () => {
    const linien = [], gesehen = new Set();   // Wege an Kachelgrenzen kommen doppelt
    for (let y = Math.floor(BOX[1]); y < BOX[3]; y++) for (let x = Math.floor(BOX[0]); x < BOX[2]; x++) {
      const datei = path.join(arg, 'osm-' + x + '-' + y + '.json');
      if (!fs.existsSync(datei)) {
        const q = '[out:json][timeout:180];way["highway"~"^(motorway|trunk|primary)$"](' + y + ',' + x + ',' + (y + 1) + ',' + (x + 1) + ');out tags geom;';
        for (let v = 1; ; v++) {
          try { fs.writeFileSync(datei, await holen(q)); break; } catch (e) { if (v >= 4) throw e; console.log('Kachel', x, y, e.message, '– neuer Versuch'); await new Promise((r) => setTimeout(r, 15000 * v)); }
        }
        console.log('Kachel', x, y, fs.statSync(datei).size, 'Bytes');
      }
      JSON.parse(fs.readFileSync(datei, 'utf8')).elements.forEach((w) => {
        if (!w.geometry || !KL[w.tags.highway] || gesehen.has(w.id)) return;
        gesehen.add(w.id);
        teile(w.geometry.map((g) => [g.lon, g.lat])).forEach((s) => linien.push({ k: KL[w.tags.highway], ref: String(w.tags.ref || '').split(';')[0].trim(), p: s }));
      });
    }
    schreibe(linien, 'Straßen: © OpenStreetMap-Mitwirkende (ODbL)');
  })().catch((e) => { console.error(e.message); process.exit(1); });
}

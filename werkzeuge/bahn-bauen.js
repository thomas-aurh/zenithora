// Baut src/daten/bahn.json: Eisenbahnstrecken für die Karte, zugeschnitten auf den Ausschnitt aus karte.json und vereinfacht.
// Quelle: Natural Earth ne_10m_railroads (gemeinfrei), echte Streckenführung, grob. Das sind Gleise, keine Fahrpläne:
// Welche Züge wo fahren, steht nicht darin.
// Klassen nach scalerank von Natural Earth: 1 Hauptstrecke (bis 6), 2 wichtige Strecke (7–8), 3 weitere Strecke (9–10).
//   curl -o <ordner>/ne_10m_railroads.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_railroads.geojson
//   node werkzeuge/bahn-bauen.js <ordner>/ne_10m_railroads.geojson
// Speicherformat wie strassen.json: [Klasse, '', x0, y0, dx1, dy1, …] in Tausendstel Grad, Differenzen ab dem Vorgänger.
'use strict';
const fs = require('fs');
const path = require('path');
const datei = process.argv[2];
if (!datei) { console.error('Aufruf: node bahn-bauen.js <ne_10m_railroads.geojson>'); process.exit(1); }
const BOX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'daten', 'karte.json'), 'utf8')).box;
const TOL = { 1: 0.004, 2: 0.005, 3: 0.006 };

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
const g = JSON.parse(fs.readFileSync(datei, 'utf8'));
const linien = [];
g.features.forEach((f) => {
  const p = f.properties, r = Number(p.scalerank);
  const k = r <= 6 ? 1 : r <= 8 ? 2 : 3;
  const ls = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
  ls.forEach((l) => teile(l).forEach((s) => linien.push({ k, ref: '', p: s })));
});
const v = verbinde(linien).map(kodiere).filter(Boolean);
const ziel = path.join(__dirname, '..', 'src', 'daten', 'bahn.json');
fs.writeFileSync(ziel, JSON.stringify({ quelle: 'Bahnstrecken: Natural Earth (gemeinfrei)', linien: v }));
console.log('bahn.json', fs.statSync(ziel).size, 'Bytes; Linien je Klasse', [1, 2, 3].map((k) => v.filter((l) => l[0] === k).length).join(' / '));

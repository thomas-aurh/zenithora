// Baut src/daten/karte.json: Grenzen und Land (Natural Earth, gemeinfrei, über world-atlas), große Seen und Flüsse
// (OpenStreetMap, ODbL, über @geo-maps), zugeschnitten auf den Alpenraum und vereinfacht.
// Einmalig von Hand, wenn sich der Ausschnitt ändern soll:
//   mkdir /tmp/geo && cd /tmp/geo && npm i world-atlas@2.0.2 topojson-client@3.1.0 lineclip@2.0.0 @geo-maps/earth-lakes-10m@0.6.0 @geo-maps/earth-rivers-10m@0.6.0
//   mkdir /tmp/geo/ne && für ne_10m_rivers_lake_centerlines und ne_10m_rivers_europe:
//     curl -o /tmp/geo/ne/<name>.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/<name>.geojson
//   node <repo>/projekte/zenithora/werkzeuge/karte-bauen.js /tmp/geo/node_modules
// Flusslinien: Natural Earth (gemeinfrei), Mittellinien bis Rang 11; Rang steuert die Strichstärke.
'use strict';
const fs = require('fs');
const path = require('path');
const nm = process.argv[2];
if (!nm) { console.error('Aufruf: node karte-bauen.js <node_modules>'); process.exit(1); }
const req = (p) => require(path.join(nm, p));
const topo = req('topojson-client');
const lineclip = req('lineclip');
const BOX = [-3.5, 40.5, 27.0, 54.5];          // Länge/Breite: mindestens 200 km um den früheren Alpenraum; breit genug, dass auch 1920 px
                                               // Fensterbreite bis Zoom 6,5 herauszoomen kann (Bretagne bis Bukarest, Rom bis Ostsee)
const TOL = 0.012;                             // Vereinfachung in Grad (etwa 1 km)

const r3 = (n) => Math.round(n * 1000) / 1000;
function dp(pts, tol) {                         // Douglas-Peucker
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
const rund = (ring) => ring.map(([x, y]) => [r3(x), r3(y)]);
function linien(geom) {                         // alle Linienzüge einer Geometrie
  if (!geom) return [];
  if (geom.type === 'LineString') return [geom.coordinates];
  if (geom.type === 'MultiLineString') return geom.coordinates;
  if (geom.type === 'Polygon') return geom.coordinates;
  if (geom.type === 'MultiPolygon') return geom.coordinates.flat();
  return [];
}
function polygone(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates];
  if (geom.type === 'MultiPolygon') return geom.coordinates;
  return [];
}
function clipLinien(ls) {
  const out = [];
  ls.forEach((l) => lineclip.clipPolyline(l, BOX).forEach((s) => { const v = rund(dp(s, TOL)); if (v.length > 1) out.push(v); }));
  return out;
}
function laenge(l) { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], (l[i][1] - l[i - 1][1])); return s; }
function flaeche(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(s / 2); }

// Grenzen zwischen Ländern und Land (für Küsten)
const welt = req('world-atlas/countries-10m.json');
const grenzen = clipLinien(linien(topo.mesh(welt, welt.objects.countries, (a, b) => a !== b)));
const landTopo = req('world-atlas/land-10m.json');
const land = [];
topo.feature(landTopo, landTopo.objects.land).features.forEach((f) => polygone(f.geometry).forEach((p) => {
  const ring = lineclip.clipPolygon(p[0], BOX);
  if (ring.length > 3) land.push(rund(dp(ring, TOL)));
}));
// Seen und breite Flussabschnitte (beide als Flächen gespeichert, GeometryCollection): nur größere
function flaechenAus(datei, minFlaeche, tol) {
  const g = JSON.parse(fs.readFileSync(path.join(nm, datei), 'utf8'));
  const geoms = g.type === 'GeometryCollection' ? g.geometries : (g.features || [g]).map((f) => f.geometry || f);
  const out = [];
  geoms.forEach((geom) => polygone(geom).forEach((p) => {
    const xs = p[0].map((c) => c[0]), ys = p[0].map((c) => c[1]);
    if (Math.max(...xs) < BOX[0] || Math.min(...xs) > BOX[2] || Math.max(...ys) < BOX[1] || Math.min(...ys) > BOX[3]) return;
    const ring = lineclip.clipPolygon(p[0], BOX);
    if (ring.length > 3 && flaeche(ring) > minFlaeche) { const v = rund(dp(ring, tol)); if (v.length > 3) out.push(v); }
  }));
  return out;
}
const seen = flaechenAus('@geo-maps/earth-lakes-10m/map.geo.json', 0.001, TOL / 3);
const fluesse = flaechenAus('@geo-maps/earth-rivers-10m/map.geo.json', 0.0004, TOL / 4);

// Flüsse als Linien (Natural Earth): [Rang, [[lon, lat], …]]
const flusslinien = [];
['ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe'].forEach((name) => {
  const g = JSON.parse(fs.readFileSync(path.join(nm, '..', 'ne', name + '.geojson'), 'utf8'));
  g.features.forEach((f) => {
    const rang = f.properties.scalerank;
    if (rang > 11) return;
    linien(f.geometry).forEach((l) => lineclip.clipPolyline(l, BOX).forEach((s) => {
      const v = rund(dp(s, TOL / 2)); if (v.length > 1 && laenge(v) > 0.08) flusslinien.push([rang, v]);
    }));
  });
});

const daten = {
  box: BOX,
  quelle: 'Grenzen, Land und Flusslinien: Natural Earth (gemeinfrei); Seen und Flüsse: © OpenStreetMap-Mitwirkende (ODbL) über geo-maps',
  land, grenzen, seen, fluesse, flusslinien
};
const ziel = path.join(__dirname, '..', 'src', 'daten', 'karte.json');
fs.writeFileSync(ziel, JSON.stringify(daten));
console.log('karte.json', fs.statSync(ziel).size, 'Bytes; Land', land.length, 'Grenzen', grenzen.length, 'Seen', seen.length, 'Flüsse', fluesse.length, 'Flusslinien', flusslinien.length);

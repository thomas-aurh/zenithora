/* Karte: zoombare Leaflet-Karte aus eingebetteten Kartendaten (Natural Earth, OpenStreetMap), weil claude.ai keine
   fremden Kartenkacheln lädt. Ohne Leaflet bleibt die frühere Skizze als Rückfall (unten, skizze()).
   Skizze:
   Wohnort mit Luftlinien-Ringen, Ideen, besuchte Orte und Städte zur Orientierung. */
var KARTE_MAX_KM = 700;
function karteRahmen(punkte) {
  var lat = punkte.map(function (p) { return p[0]; }), lon = punkte.map(function (p) { return p[1]; });
  var r = { latMin: Math.min.apply(null, lat) - 0.35, latMax: Math.max.apply(null, lat) + 0.35, lonMin: Math.min.apply(null, lon) - 0.5, lonMax: Math.max.apply(null, lon) + 0.5 };
  r.cos = Math.cos((r.latMin + r.latMax) / 2 * Math.PI / 180);
  r.b = 1000; r.s = r.b / ((r.lonMax - r.lonMin) * r.cos); r.h = Math.round((r.latMax - r.latMin) * r.s);
  return r;
}
function xy(r, p) { return [Math.round((p[1] - r.lonMin) * r.cos * r.s), Math.round((r.latMax - p[0]) * r.s)]; }

function skizze() {
  var heim = P.heimat_koord;
  var ideen = IDEEN.filter(function (i) { return i.koord; });
  var nah = function (k) { return km(heim, k) <= KARTE_MAX_KM; };
  var besucht = Object.keys(P.orte_koord).map(function (n) { return { name: n, k: P.orte_koord[n] }; });
  var orient = Object.keys(P.orientierung).map(function (n) { return { name: n, k: P.orientierung[n] }; })
    .filter(function (o) {
      return !besucht.some(function (b) { return b.name === o.name; }) &&
        !ideen.some(function (i) { return (i.karte_name || kurztitel(i.titel)) === o.name; });
    });
  var alle = [heim].concat(ideen.map(function (i) { return i.koord; }).filter(nah), besucht.map(function (b) { return b.k; }).filter(nah));
  var r = karteRahmen(alle);
  var h = xy(r, heim);
  var svg = [], marken = [], schilder = [];
  var belegt = [];
  function frei(b) { return !belegt.some(function (o) { return b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y; }); }
  function punkt(p, rad) { belegt.push({ x: p[0] - rad, y: p[1] - rad, w: rad * 2, h: rad * 2 }); }
  // Beschriftung neben einen Punkt setzen: rechts, links, oben oder unten, je nachdem wo Platz ist.
  // pflicht = auch ohne Platz rechts setzen (Ideen); sonst lieber weglassen.
  function schild(p, text, klasse, gr, breite, pflicht, obenZuerst) {
    var w = Math.round(text.length * gr * breite) + 4, hh = gr + 2;
    var lagen = [
      { x: p[0] + 10, y: p[1] - hh / 2, a: 'start' }, { x: p[0] - 10 - w, y: p[1] - hh / 2, a: 'end' },
      { x: p[0] - w / 2, y: p[1] - 10 - hh, a: 'middle' }, { x: p[0] - w / 2, y: p[1] + 10, a: 'middle' }
    ];
    if (obenZuerst) lagen.unshift(lagen.splice(2, 1)[0]);
    var l = lagen.filter(function (o) { return o.x >= 0 && o.x + w <= r.b && o.y >= 0 && o.y + hh <= r.h && frei({ x: o.x, y: o.y, w: w, h: hh }); })[0];
    if (!l) { if (!pflicht) return ''; l = lagen[0]; }
    belegt.push({ x: l.x, y: l.y, w: w, h: hh });
    var tx = l.a === 'start' ? l.x : l.a === 'end' ? l.x + w : l.x + w / 2;
    return '<text class="' + klasse + '" text-anchor="' + l.a + '" x="' + Math.round(tx) + '" y="' + Math.round(l.y + gr - 1) + '">' + esc(text) + '</text>';
  }
  [100, 200, 300, 400, 500].forEach(function (d) {
    var ry = Math.round(d / 111.2 * r.s);
    svg.push('<ellipse class="ring" cx="' + h[0] + '" cy="' + h[1] + '" rx="' + ry + '" ry="' + ry + '"/>');
  });
  // Punkte zuerst belegen, damit keine Beschriftung einen Punkt verdeckt
  var ideenNah = ideen.filter(function (i) { return nah(i.koord); });
  punkt(h, 8);
  ideenNah.forEach(function (i) { punkt(xy(r, i.koord), 8); });
  besucht.forEach(function (b) { if (nah(b.k)) punkt(xy(r, b.k), 5); });
  orient.forEach(function (o) { if (nah(o.k)) punkt(xy(r, o.k), 3); });
  schilder.push('<g class="heim"><circle cx="' + h[0] + '" cy="' + h[1] + '" r="7"/>' + schild(h, P.wohnort, 'heim-text', 16, 0.52, true, true) + '</g>');
  var draussen = [];
  ideen.forEach(function (i) {
    if (!nah(i.koord)) { draussen.push(i); return; }
    var p = xy(r, i.koord), bl = bilanz(i.id), rid = reiseZuIdee(i.id);
    var klasse = 'idee' + (bl.punkte > 0 ? ' gemerkt' : '') + (rid ? ' geplant' : '') + (zustand.karteWahl === i.id ? ' gewaehlt' : '');
    marken.push('<g class="' + klasse + '" data-karte="' + esc(i.id) + '" tabindex="0" role="button" aria-label="' + esc(i.titel) + '">' +
      '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (zustand.karteWahl === i.id ? 9 : 7) + '"/>' +
      schild(p, i.karte_name || kurztitel(i.titel), 'idee-text', 15, 0.5, true) + '</g>');
  });
  besucht.forEach(function (b) {
    if (!nah(b.k)) return;
    var p = xy(r, b.k);
    svg.push('<g class="besucht"><rect x="' + (p[0] - 4) + '" y="' + (p[1] - 4) + '" width="8" height="8" transform="rotate(45 ' + p[0] + ' ' + p[1] + ')"/>' +
      schild(p, b.name, '', 13, 0.56, false) + '<title>Da waren wir: ' + esc(b.name) + '</title></g>');
  });
  orient.forEach(function (o) {
    if (!nah(o.k)) return;
    var p = xy(r, o.k);
    svg.push('<circle class="orient" cx="' + p[0] + '" cy="' + p[1] + '" r="3"/>' + schild(p, o.name, 'orient-text', 14, 0.56, false));
  });
  [100, 200, 300, 400, 500].forEach(function (d) {
    var ry = Math.round(d / 111.2 * r.s), y = h[1] - ry;
    if (y < 14) return;
    var b = { x: h[0] - 22, y: y - 8, w: 44, h: 16 };
    if (frei(b)) { belegt.push(b); svg.push('<text class="ring-text" text-anchor="middle" x="' + h[0] + '" y="' + (y + 4) + '">' + d + ' km</text>'); }
  });
  svg = svg.concat(marken, schilder);

  var w = zustand.karteWahl && IDEE[zustand.karteWahl];
  var info = w ? '<div class="karte-info"><div><b>' + esc(w.titel) + '</b><div class="leise">' + esc(w.region) + ', ' + esc(LAND[w.land] || w.land) + ' · ' +
    Math.round(km(heim, w.koord)) + ' km Luftlinie' + (fahrt(w).h != null ? ' · ' + (fahrt(w).geschaetzt ? '≈ ' : '') + stunden(fahrt(w).h) + ' Fahrt' : '') + '</div></div>' +
    '<div class="knoepfe"><button type="button" data-zeige="' + esc(w.id) + '">Idee ansehen</button>' +
    (reiseZuIdee(w.id) ? '<button type="button" data-reise-oeffnen="' + esc(reiseZuIdee(w.id)) + '">Zur Reise</button>'
      : '<button type="button" data-planen="' + esc(w.id) + '"' + (S.schreiben ? '' : ' disabled') + '>Als Reise planen</button>') + '</div></div>'
    : '<p class="hinweis">Einen Punkt antippen, dann steht hier, was es ist.</p>';
  $('ansicht-karte').innerHTML =
    '<h2>Karte</h2>' +
    '<p class="hinweis">Skizze ohne Straßen: Die Ringe zeigen die Luftlinie ab ' + esc(P.wohnort) + ', die Fahrzeit steht bei jeder Idee.</p>' +
    '<div class="karte-rahmen"><svg viewBox="0 0 ' + r.b + ' ' + r.h + '" role="img" aria-label="Karte mit Ideen und besuchten Orten rund um ' + esc(P.wohnort) + '">' + svg.join('') + '</svg></div>' +
    '<div class="legende"><span><i class="l-idee"></i>Idee</span><span><i class="l-gemerkt"></i>gemerkt</span><span><i class="l-geplant"></i>als Reise geplant</span>' +
    '<span><i class="l-besucht"></i>da waren wir</span><span><i class="l-heim"></i>zuhause</span></div>' +
    info +
    (draussen.length ? '<p class="hinweis">Weiter weg, nicht auf der Skizze: ' + draussen.map(function (i) {
      return '<button type="button" class="link" data-karte="' + esc(i.id) + '">' + esc(kurztitel(i.titel)) + ' (' + Math.round(km(heim, i.koord) / 10) * 10 + ' km)</button>';
    }).join(', ') + '</p>' : '');
}
KLICK.push(function (t) {
  if (t.dataset.karte) { zustand.karteWahl = zustand.karteWahl === t.dataset.karte ? null : t.dataset.karte; render(); return true; }
  return false;
});

/* ---------- Leaflet-Karte ----------
   Ebenen von unten nach oben: Landfarbe, Relief (Graubild, mix-blend-mode soft-light), Meer, Seen, Flüsse, Grenzen,
   Länder- und Städtenamen, Ideen als Stecknadeln. Beschriftungen, die sich überdecken, blendet entwirren() aus. */
var LK = { map: null, punkte: null };
// Ländernamen und Meere: Lage der Beschriftung von Hand (Breite, Länge)
var LAENDER_NAMEN = [
  ['DEUTSCHLAND', 50.75, 9.6], ['ÖSTERREICH', 47.85, 15.4], ['SCHWEIZ', 46.75, 7.75], ['ITALIEN', 45.05, 10.9],
  ['FRANKREICH', 47.3, 5.0], ['TSCHECHIEN', 49.45, 15.9], ['SLOWENIEN', 46.0, 15.45], ['KROATIEN', 45.35, 16.4],
  ['UNGARN', 47.25, 17.7], ['POLEN', 51.3, 16.6], ['BELGIEN', 50.55, 4.6],
  ['NIEDERLANDE', 52.3, 5.6], ['SLOWAKEI', 48.75, 19.6], ['SERBIEN', 44.0, 20.7], ['BOSNIEN UND HERZEGOWINA', 44.15, 17.8],
  ['RUMÄNIEN', 46.4, 23.6], ['BULGARIEN', 42.9, 24.2], ['GROSSBRITANNIEN', 52.6, -1.2]
];
var MEERE = [['Adria', 43.2, 15.6], ['Ligurisches Meer', 43.55, 8.9], ['Tyrrhenisches Meer', 41.4, 11.2], ['Golfe du Lion', 42.75, 4.3], ['Nordsee', 53.9, 4.2], ['Ärmelkanal', 50.1, -1.2], ['Ostsee', 54.35, 13.0], ['Golf von Biskaya', 45.2, -1.6]];
function ll(c) { return [c[1], c[0]]; }
function karteGrund(map) {
  var b = KARTE.box, rahmen = [[b[1], b[0]], [b[1], b[2]], [b[3], b[2]], [b[3], b[0]]];
  map.createPane('kLand').style.zIndex = 200;
  map.createPane('kRelief').style.zIndex = 250;
  map.createPane('kNamen').style.zIndex = 450;
  map.getPane('kRelief').classList.add('k-relief');
  map.getPane('kNamen').style.pointerEvents = 'none';
  map.createPane('kStrassen').style.zIndex = 390;
  map.getPane('kStrassen').style.pointerEvents = 'none';
  strassenBauen(map);
  bahnBauen(map);
  verkehrBauen(map);
  // Landfarbe über den ganzen Rahmen, darüber das Relief; Meer deckt beides ab
  L.polygon([[b[1] - 2, b[0] - 3], [b[1] - 2, b[2] + 3], [b[3] + 2, b[2] + 3], [b[3] + 2, b[0] - 3]],
    { pane: 'kLand', renderer: L.svg({ pane: 'kLand' }), className: 'k-land', interactive: false, stroke: false, fillOpacity: 1 }).addTo(map);
  if (RELIEF && RELIEF.bild) L.imageOverlay(RELIEF.bild, RELIEF.grenzen, { pane: 'kRelief', interactive: false, className: 'k-relief-bild' }).addTo(map);
  var g = L.layerGroup();
  L.polygon([rahmen].concat(KARTE.land.map(function (r) { return r.map(ll); })), { className: 'k-meer', interactive: false, stroke: false, fillOpacity: 1 }).addTo(g);
  KARTE.seen.concat(KARTE.fluesse).forEach(function (r) { L.polygon(r.map(ll), { className: 'k-wasser', interactive: false, weight: 0.6, fillOpacity: 1 }).addTo(g); });
  (KARTE.flusslinien || []).forEach(function (f) {
    // kleine Flüsse (Rang 10–11) erst beim Heranzoomen, sonst wird die Übersicht unruhig
    L.polyline(f[1].map(ll), { className: 'k-fluss' + (f[0] >= 10 ? ' k-fluss-klein' : ''), interactive: false,
      weight: f[0] <= 4 ? 2.2 : f[0] <= 8 ? 1.5 : 1, lineCap: 'round', lineJoin: 'round' }).addTo(g);
  });
  KARTE.grenzen.forEach(function (l) {
    L.polyline(l.map(ll), { className: 'k-grenze-saum', interactive: false, weight: 5 }).addTo(g);
    L.polyline(l.map(ll), { className: 'k-grenze', interactive: false, weight: 1.3, dashArray: '7 3 2 3' }).addTo(g);
  });
  g.addTo(map);
  var namen = function (liste, kl) {
    liste.forEach(function (n) {
      L.marker([n[1], n[2]], { pane: 'kNamen', interactive: false, keyboard: false,
        icon: L.divIcon({ className: kl, html: '<span>' + esc(n[0]) + '</span>', iconSize: [0, 0] }) }).addTo(map);
    });
  };
  namen(LAENDER_NAMEN, 'k-land-name'); namen(MEERE, 'k-meer-name');
}
// Straßen: Linien aus strassen.json (Klasse, Nummer, x0, y0, dx, dy, … in Tausendstel Grad) auf einer Canvas-Ebene.
// Autobahnen immer, Fernstraßen ab Zoom 6,5, Bundes- und Hauptstraßen ab Zoom 7,5.
function strassenLinien(l) {
  var x = l[2], y = l[3], p = [[y / 1000, x / 1000]];
  for (var i = 4; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; p.push([y / 1000, x / 1000]); }
  return p;
}
function strassenBauen(map) {
  LK.strassen = { 1: L.layerGroup(), 2: L.layerGroup(), 3: L.layerGroup() }; LK.strassenLinien = [];
  if (!STRASSEN || !STRASSEN.linien) return;
  var css = getComputedStyle(document.documentElement), farbe = function (n) { return css.getPropertyValue(n).trim(); };
  var r = L.canvas({ pane: 'kStrassen', padding: 0.3 });
  var stil = {
    1: [{ color: farbe('--k-ab-rand'), weight: 4.2 }, { color: farbe('--k-ab'), weight: 2.6 }],
    2: [{ color: farbe('--k-fs-rand'), weight: 3.4 }, { color: farbe('--k-fs'), weight: 2 }],
    3: [{ color: farbe('--k-hs-rand'), weight: 2.6 }, { color: farbe('--k-hs'), weight: 1.4 }]
  };
  [3, 2, 1].forEach(function (k) {
    var linien = STRASSEN.linien.filter(function (l) { return l[0] === k; }).map(strassenLinien);
    stil[k].forEach(function (s) {
      var pl = L.polyline(linien, { renderer: r, interactive: false, color: s.color, weight: s.weight, opacity: 1, lineCap: 'round', lineJoin: 'round', smoothFactor: 1.2 }).addTo(LK.strassen[k]);
      LK.strassenLinien.push({ pl: pl, weight: s.weight, rand: s === stil[k][0] });
    });
  });
}
function strassenZeigen() {
  if (!LK.map || !LK.strassen) return;
  var z = LK.map.getZoom(), an = zustand.karteStrassen;
  [[1, 0], [2, 6.5], [3, 7.5]].forEach(function (e) {
    var soll = an && z >= e[1], g = LK.strassen[e[0]];
    if (soll && !LK.map.hasLayer(g)) g.addTo(LK.map); else if (!soll && LK.map.hasLayer(g)) LK.map.removeLayer(g);
  });
  // In der Übersicht dünn und ohne Rand, beim Heranzoomen kräftiger
  var f = z < 6 ? 0.4 : z < 7 ? 0.6 : z < 8 ? 0.8 : 1;
  (LK.strassenLinien || []).forEach(function (s) {
    if (s.f === f) return; s.f = f;
    s.pl.setStyle({ weight: s.weight * f, opacity: s.rand && z < 7 ? 0 : z < 6.5 ? 0.75 : 1 });
  });
}
// Große Bahnhöfe und Flughäfen (verkehr.json): eigene Ebene, Namen beim Antippen oder Überfahren; in der Übersicht nur
// Flughäfen, Bahnhöfe ab Zoom 6.
function verkehrBauen(map) {
  LK.bahn = L.layerGroup(); LK.flug = L.layerGroup();
  if (!VERKEHR) return;
  map.createPane('kVerkehr').style.zIndex = 420;
  var bahnIcon = L.divIcon({ className: 'k-bahn', iconSize: [14, 14], html: '<svg viewBox="0 0 14 14" aria-hidden="true"><rect x="1" y="1" width="12" height="12" rx="3"/><path d="M4.5 4h5v4.2h-5zM5 10.2l-.8 1.3M9 10.2l.8 1.3"/></svg>' });
  var flugIcon = L.divIcon({ className: 'k-flug', iconSize: [16, 16], html: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.2"/><path d="M8 3.2l.9 3.6 3.6 1.7v1l-3.6-.8-.4 2.5 1.2.9v.8L8 12.3l-1.7.6v-.8l1.2-.9-.4-2.5-3.6.8v-1l3.6-1.7z"/></svg>' });
  VERKEHR.bahnhoefe.forEach(function (b) {
    L.marker([b[1], b[2]], { pane: 'kVerkehr', icon: bahnIcon, keyboard: false, title: b[0] })
      .bindTooltip('Bahnhof ' + b[0], { direction: 'top', className: 'k-text k-text-klein', offset: [0, -6] }).addTo(LK.bahn);
  });
  VERKEHR.flughaefen.forEach(function (f) {
    L.marker([f[2], f[3]], { pane: 'kVerkehr', icon: flugIcon, keyboard: false, title: 'Flughafen ' + f[1] + ' (' + f[0] + ')' })
      .bindTooltip('Flughafen ' + f[1] + ' (' + f[0] + ')', { direction: 'top', className: 'k-text k-text-klein', offset: [0, -7] }).addTo(LK.flug);
  });
}
// Bahnstrecken (bahn.json, Format wie die Straßen): Gleis als dunkle Linie mit hellem Strichband, Hauptstrecken immer,
// wichtige ab Zoom 7, weitere ab 8. Es sind Gleise, keine Fahrpläne.
function bahnBauen(map) {
  LK.gleise = { 1: L.layerGroup(), 2: L.layerGroup(), 3: L.layerGroup() }; LK.gleisLinien = [];
  if (!BAHN || !BAHN.linien) return;
  map.createPane('kBahn').style.zIndex = 395;
  map.getPane('kBahn').style.pointerEvents = 'none';
  var css = getComputedStyle(document.documentElement), farbe = function (n) { return css.getPropertyValue(n).trim(); };
  var r = L.canvas({ pane: 'kBahn', padding: 0.3 });
  var breite = { 1: [3.4, 1.6], 2: [2.6, 1.1], 3: [1.8, 0] };
  [3, 2, 1].forEach(function (k) {
    var linien = BAHN.linien.filter(function (l) { return l[0] === k; }).map(strassenLinien);
    var aussen = L.polyline(linien, { renderer: r, interactive: false, color: farbe('--k-gleis'), weight: breite[k][0], opacity: 1, lineCap: 'butt', lineJoin: 'round', smoothFactor: 1.2 }).addTo(LK.gleise[k]);
    LK.gleisLinien.push({ pl: aussen, weight: breite[k][0] });
    if (breite[k][1]) {
      var innen = L.polyline(linien, { renderer: r, interactive: false, color: farbe('--k-gleis-innen'), weight: breite[k][1], opacity: 1, dashArray: '5 5', lineCap: 'butt', smoothFactor: 1.2 }).addTo(LK.gleise[k]);
      LK.gleisLinien.push({ pl: innen, weight: breite[k][1], innen: true });
    }
  });
}
function bahnZeigen() {
  if (!LK.map || !LK.gleise) return;
  var z = LK.map.getZoom(), an = zustand.karteVerkehr !== false && !LK.kachel;
  [[1, 0], [2, 7], [3, 8]].forEach(function (e) {
    var soll = an && z >= e[1], g = LK.gleise[e[0]];
    if (soll && !LK.map.hasLayer(g)) g.addTo(LK.map); else if (!soll && LK.map.hasLayer(g)) LK.map.removeLayer(g);
  });
  var f = z < 6 ? 0.55 : z < 7 ? 0.75 : 1;
  (LK.gleisLinien || []).forEach(function (s) {
    if (s.f === f) return; s.f = f;
    s.pl.setStyle({ weight: s.weight * f, opacity: s.innen && z < 6.5 ? 0 : 1 });
  });
}
function verkehrZeigen() {
  bahnZeigen();
  if (!LK.map || !LK.bahn) return;
  // Beim Wählen des Wohnorts ausgeblendet, damit ein Klick auf einen Bahnhof nicht den Klick auf die Karte schluckt
  var z = LK.map.getZoom(), an = zustand.karteVerkehr !== false && !zustand.wohnortWaehlen;
  [[LK.flug, 0], [LK.bahn, 6]].forEach(function (e) {
    var soll = an && z >= e[1];
    if (soll && !LK.map.hasLayer(e[0])) e[0].addTo(LK.map); else if (!soll && LK.map.hasLayer(e[0])) LK.map.removeLayer(e[0]);
  });
}
// Online-Karte (Mischlösung): Wo fremde Kartenbilder laden dürfen (Datei im Browser mit Netz), dieselben Karten wie in
// Gipfel & Gasse: OpenStreetMap oder OpenTopoMap mit allen Straßen. Auf claude.ai blockiert die Seite fremde Bilder,
// dann bleibt die eingebaute Karte. Geprüft wird mit einem einzelnen Kartenbild.
var KACHELN = {
  osm: { name: 'OpenStreetMap', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19,
    quelle: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende' },
  topo: { name: 'Wanderkarte', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', max: 17,
    quelle: 'Karte: © <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC-BY-SA), Daten: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende, SRTM' }
};
function kachelnPruefen() {
  if (LK.kachelnGeprueft) return; LK.kachelnGeprueft = true;
  var img = new Image(), fertig = false;
  var ja = function () { if (fertig) return; fertig = true; LK.online = true; if (!zustand.karteBild) zustand.karteBild = 'osm'; kartenbildSetzen(); render(); };
  img.onload = function () { if (img.naturalWidth > 0) ja(); };
  img.onerror = function () { fertig = true; };
  img.src = 'https://tile.openstreetmap.org/5/17/11.png';
}
function kartenbildSetzen() {
  if (!LK.map) return;
  var art = LK.online && zustand.karteBild && zustand.karteBild !== 'eigen' ? zustand.karteBild : null;
  if (LK.kachel && LK.kachelArt !== art) { LK.map.removeLayer(LK.kachel); LK.kachel = null; }
  if (art && !LK.kachel) {
    LK.kachel = L.tileLayer(KACHELN[art].url, { maxZoom: KACHELN[art].max, attribution: KACHELN[art].quelle, subdomains: 'abc' }).addTo(LK.map);
    LK.kachelArt = art;
  }
  if (!LK.namensnennung) LK.namensnennung = L.control.attribution({ prefix: false, position: 'bottomright' });
  if (art) { LK.namensnennung.addTo(LK.map); LK.map.setMaxZoom(KACHELN[art].max); LK.map.setMaxBounds(null); LK.map.setMinZoom(4); }
  else { LK.map.removeControl(LK.namensnennung); LK.map.setMaxZoom(9); if (LK.grenzen) { LK.map.setMaxBounds(LK.grenzen); LK.minZoom(); } }
  $('lkarte').classList.toggle('kacheln', !!art);
}
function karteInfoSchliessen() { zustand.karteWahl = null; zustand.karteVorschlag = null; kartePunkte(); infoZeigen(); seiteZeigen(); }
function infoZeigen() {
  var f = $('karte-info'), w = zustand.karteWahl && IDEE[zustand.karteWahl], v = !w && vorschlagGewaehlt();
  if (zustand.wohnortWaehlen) { w = null; v = null; } // beim Wählen des Wohnorts frei für den Klick auf die Karte
  f.hidden = !w && !v; f.innerHTML = w ? infoHtml(w) : v ? vorschlagInfoHtml(v) : '';
}
function infoHtml(w) {
  if (!w) return '';
  var rid = reiseZuIdee(w.id), fz = fahrt(w);
  return '<div class="karte-info"><div><b>' + esc(w.titel) + '</b><div class="leise">' + esc(w.region) + ', ' + esc(LAND[w.land] || w.land) + ' · ' +
    Math.round(km(P.heimat_koord, w.koord)) + ' km Luftlinie' + (fz.h != null ? ' · ' + (fz.geschaetzt ? '≈ ' : '') + stunden(fz.h) + ' Fahrt' : '') + '</div></div>' +
    '<div class="knoepfe"><button type="button" data-zeige="' + esc(w.id) + '">Idee ansehen</button>' +
    (rid ? '<button type="button" data-reise-oeffnen="' + esc(rid) + '">Zur Reise</button>'
      : '<button type="button" data-planen="' + esc(w.id) + '"' + (S.schreiben ? '' : ' disabled') + '>Als Reise planen</button>') +
    '<a class="knopf-link gug" href="' + gugLink(w.koord, w.titel) + '" target="_blank" rel="noopener">Gipfel &amp; Gasse</a>' +
    '<a class="knopf-link" href="' + osmLink(w.koord, 12) + '" target="_blank" rel="noopener">OpenStreetMap</a>' +
    '<button type="button" class="leise-knopf" data-karte-info-zu="1" aria-label="Info schließen">Schließen</button></div>' +
    anreiseZeile(w) + routeZeile(w) + '</div>';
}
function nadel(kl, gross, farbe) {
  var w = gross ? 30 : 24, h = gross ? 40 : 32;
  return L.divIcon({ className: 'k-nadel ' + kl, iconSize: [w, h], iconAnchor: [w / 2, h - 1], tooltipAnchor: [0, -h * 0.62],
    html: '<svg viewBox="0 0 24 32" width="' + w + '" height="' + h + '" aria-hidden="true"' + (farbe ? ' style="color:' + farbe + '"' : '') + '><path d="M12 31C12 31 2 18.6 2 11.5A10 10 0 0 1 22 11.5C22 18.6 12 31 12 31z"/><circle cx="12" cy="11.5" r="4"/></svg>' });
}
// Beschriftungen nach Rang setzen; was eine wichtigere überdeckt, wird ausgeblendet (beim Antippen/Überfahren sichtbar)
function entwirren() {
  if (!LK.map) return;
  var box = LK.map.getContainer();
  var schilder = [].slice.call(box.querySelectorAll('.k-text-idee, .k-stadt'));
  schilder.forEach(function (el) { el.classList.remove('k-weg'); });
  var hindernisse = [].slice.call(box.querySelectorAll('.k-nadel svg, .k-heim-punkt i')).map(function (el) {
    var r = el.getBoundingClientRect(); return { l: r.left + 3, r: r.right - 3, o: r.top + 2, u: r.bottom - 6, zu: el.parentNode.dataset.zu };
  });
  var rang = function (el) { var m = /\bp(\d)\b/.exec(el.className); return m ? +m[1] : 0; };
  schilder.sort(function (a, b) { return rang(b) - rang(a); });
  var belegt = [];
  schilder.forEach(function (el) {
    var r = el.getBoundingClientRect(), b = { l: r.left - 2, r: r.right + 2, o: r.top - 1, u: r.bottom + 1 };
    var stoesst = function (o) { return b.l < o.r && b.r > o.l && b.o < o.u && b.u > o.o; };
    var eigen = el.dataset.zu;
    if (belegt.some(stoesst) || hindernisse.some(function (h) { return h.zu !== eigen && stoesst(h); })) { el.classList.add('k-weg'); return; }
    belegt.push(b);
  });
}
function kartePunkte() {
  // Beschriftungen ausdrücklich entfernen: clearLayers allein lässt dauerhafte Tooltips in Leaflet 1.9 stehen
  var g = LK.punkte; g.eachLayer(function (l) { if (l.unbindTooltip) l.unbindTooltip(); }); g.clearLayers();
  var tp = LK.map.getPane('tooltipPane'); while (tp.firstChild) tp.removeChild(tp.firstChild);
  var heim = P.heimat_koord;
  ringeZeichnen(g);
  Object.keys(P.orientierung || {}).forEach(function (n) {
    if (P.orte_koord[n]) return;
    L.marker(P.orientierung[n], { pane: 'kNamen', interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'k-stadt-punkt', html: '<i></i><span class="k-stadt p0">' + esc(n) + '</span>', iconSize: [7, 7] }) }).addTo(g);
  });
  besuchtZeichnen(g);
  // Beschriftung nach links, wenn rechts daneben (bis ~45 km) eine andere Idee liegt
  var links = {};
  IDEEN.forEach(function (i) {
    if (!i.koord) return;
    links[i.id] = IDEEN.some(function (j) { return j !== i && j.koord && j.koord[1] > i.koord[1] && j.koord[1] - i.koord[1] < 0.75 && Math.abs(j.koord[0] - i.koord[0]) < 0.22 && !links[j.id]; });
  });
  IDEEN.forEach(function (i) {
    if (!i.koord) return;
    var bl = bilanz(i.id), rid = reiseZuIdee(i.id), schonDa = besuchtTreffer(i), gew = zustand.karteWahl === i.id;
    // Filter der Seitenleiste (dieselben wie bei den Ideen); die gewählte und geplante Ideen bleiben immer sichtbar
    if (!gew && !rid && !kartePasst(i)) return;
    var kl = (bl.punkte > 0 ? ' gemerkt' : '') + (rid ? ' geplant' : '') + (schonDa ? ' schon-da' : '') + (gew ? ' gewaehlt' : '');
    var prio = gew ? 5 : rid ? 4 : bl.punkte > 0 ? 3 : schonDa ? 1 : 2;
    var kt = klimaWert(i);
    var m = L.marker(i.koord, { icon: nadel(kl + (kt ? ' klima' : ''), gew, kt ? kt.farbe : null), title: i.titel, riseOnHover: true, zIndexOffset: prio * 100 })
      .bindTooltip((i.karte_name || kurztitel(i.titel)) + (kt ? ' ' + kt.text : ''), { permanent: true, direction: links[i.id] ? 'left' : 'right',
        className: 'k-text k-text-idee p' + prio, offset: [links[i.id] ? -10 : 10, 0] });
    m.on('add', function () {
      var e = m.getElement(), t = m.getTooltip() && m.getTooltip().getElement();
      if (e) e.dataset.zu = i.id;
      if (t) t.dataset.zu = i.id;
    });
    m.on('mouseover', function () { var t = m.getTooltip().getElement(); if (t) t.classList.add('k-zeigen'); });
    m.on('mouseout', function () { var t = m.getTooltip().getElement(); if (t) t.classList.remove('k-zeigen'); });
    m.on('click', function () { zustand.karteWahl = zustand.karteWahl === i.id ? null : i.id; zustand.karteVorschlag = null; kartePunkte(); infoZeigen(); seiteZeigen(); });
    m.addTo(g);
  });
  vorschlaegeZeichnen(g);
  routeZeichnen(g);
  L.marker(heim, { interactive: false, keyboard: false, zIndexOffset: 1000,
    icon: L.divIcon({ className: 'k-heim-punkt', html: '<i></i>', iconSize: [16, 16] }) })
    .bindTooltip(P.wohnort, { permanent: true, direction: 'top', className: 'k-text k-text-heim', offset: [0, -8] }).addTo(g);
  setTimeout(entwirren, 0);
}
ANSICHT.karte = function () {
  if (!window.L || !KARTE) { skizze(); return; }
  var el = $('ansicht-karte');
  if (!$('lkarte')) {
    // Karte so groß wie das Fenster unter dem Kopf; Schalter und Infos liegen auf der Karte, Erklärungen darunter
    el.innerHTML = '<h2 class="nur-sr">Karte</h2>' +
      '<div id="wohnort-banner" class="frage" hidden>Tippe auf die Karte, wo ihr wohnt. <button type="button" data-wohnort-ende="1">Abbrechen</button></div>' +
      '<div class="karte-flaeche"><div class="karte-oben">' +
      '<span class="karte-schalter"><button type="button" class="chip" id="karte-liste" data-karte-liste="1" aria-pressed="false" aria-controls="karte-seite">Liste</button>' +
      '<button type="button" class="chip" id="karte-strassen" data-strassen="1" aria-pressed="true">Straßen</button>' +
      '<button type="button" class="chip" id="karte-verkehr" data-verkehr="1" aria-pressed="true">Bahn &amp; Flug</button>' +
      '<button type="button" class="chip" id="karte-ringe" data-ringe="1" aria-pressed="false">Ringe: aus</button>' +
      '<label class="chip karte-klima-wahl"><span class="nur-sr">Klima je Monat</span><select id="karte-klima" aria-label="Nadeln nach Klima im Monat färben"></select></label>' +
      '<button type="button" class="chip" id="karte-vs" data-karte-vs="1" aria-pressed="true" hidden>✦ Claude</button>' +
      '<button type="button" class="chip" id="karte-rueck" data-karte-rueck="1" aria-pressed="false">Rückblick</button>' +
      '<button type="button" class="chip" id="karte-voll" data-vollbild="1" aria-pressed="false">Vollbild</button></span>' +
      '<span class="karte-bilder" id="karte-bilder" hidden><span class="leise">Kartenbild:</span>' +
      '<button type="button" class="chip" data-kartenbild="osm">OpenStreetMap</button><button type="button" class="chip" data-kartenbild="topo">Wanderkarte</button>' +
      '<button type="button" class="chip" data-kartenbild="eigen">Eingebaut</button></span></div>' +
      '<div id="lkarte" class="lkarte" role="region" aria-label="Karte mit Ideen, Reisen, besuchten Orten, Bahnhöfen und Flughäfen"></div>' +
      '<aside id="karte-seite" class="karte-seite" aria-label="Liste und Suche zur Karte" hidden>' + seiteGeruest() + '</aside>' +
      '<div id="karte-klima-legende" class="karte-klima-legende" hidden></div>' +
      '<div id="karte-info" class="karte-info-feld" hidden></div></div>' +
      '<p class="hinweis" id="karte-hinweis"></p>' +
      '<div class="legende"><span><i class="l-idee"></i>Idee</span><span><i class="l-gemerkt"></i>gemerkt</span><span><i class="l-geplant"></i>als Reise geplant</span>' +
      '<span><i class="l-besucht"></i>da waren wir</span><span><i class="l-heim"></i>zuhause</span>' +
      '<span><i class="l-vs"></i>Vorschlag von Claude (ungeprüft)</span><span><i class="l-route"></i>Anfahrt</span><span><i class="l-tag"></i>Tag im Tagesplan</span>' +
      '<span><i class="l-gleis"></i>Bahnstrecke</span><span><i class="l-bahn"></i>großer Bahnhof</span><span><i class="l-flug"></i>großer Flughafen</span>' +
      '<span><i class="l-ab"></i>Autobahn</span><span><i class="l-fs"></i>Fernstraße</span><span><i class="l-hs"></i>Bundes-/Hauptstraße (ab Zoom 7½)</span></div>' +
      '<p class="hinweis" id="karte-weit"></p>' +
      '<p class="hinweis klein">Kartendaten: ' + esc(KARTE.quelle) + (RELIEF ? '; ' + esc(RELIEF.quelle) : '') + (STRASSEN ? '; ' + esc(STRASSEN.quelle) : '') + (VERKEHR ? '; ' + esc(VERKEHR.quelle) : '') + (BAHN ? '; ' + esc(BAHN.quelle) : '') +
      '. Straßen und Wege zeigt OpenStreetMap selbst; Touren vor Ort plant Gipfel &amp; Gasse (beide als Knopf bei jeder Idee).</p>';
    var b = KARTE.box;
    LK.map = L.map('lkarte', { zoomSnap: 0.5, minZoom: 5, maxZoom: 9, maxBounds: [[b[1] - 1, b[0] - 2], [b[3] + 1, b[2] + 2]], attributionControl: false, worldCopyJump: false });
    karteGrund(LK.map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(LK.map);
    vollbildKnopf(LK.map);
    LK.punkte = L.layerGroup().addTo(LK.map);
    var punkte = [P.heimat_koord].concat(IDEEN.filter(function (i) { return i.koord && km(P.heimat_koord, i.koord) < KARTE_MAX_KM; }).map(function (i) { return i.koord; }));
    // Nicht weiter herauszoomen, als Kartendaten da sind (sonst sieht man den Rand des Ausschnitts)
    var datenRahmen = L.latLngBounds([b[1], b[0]], [b[3], b[2]]);
    LK.minZoom = function () { LK.map.setMinZoom(Math.ceil(LK.map.getBoundsZoom(datenRahmen, true) * 2) / 2); };
    LK.grenzen = datenRahmen; // genau der Datenrahmen: außerhalb fehlen Meer und Grenzen
    LK.map.setMaxBounds(LK.grenzen);
    LK.minZoom();
    LK.map.on('resize', function () { if (!LK.kachel) LK.minZoom(); });
    kachelnPruefen();
    LK.map.fitBounds(punkte, { padding: [30, 30] });
    var stufe = function () { var z = LK.map.getZoom(); $('lkarte').classList.toggle('weit', z < 6); $('lkarte').classList.toggle('nah', z >= 7.5); strassenZeigen(); verkehrZeigen(); entwirren(); };
    LK.map.on('zoomend', stufe); stufe();
    LK.map.on('click', function (e) {
      if (!zustand.wohnortWaehlen) return;
      zustand.wohnortWaehlen = false;
      profilSpeichern({ heimat_koord: [Math.round(e.latlng.lat * 1000) / 1000, Math.round(e.latlng.lng * 1000) / 1000] });
      melde('Wohnort gesetzt. Fahrzeiten für andere Orte sind jetzt grob geschätzt.');
    });
  }
  $('wohnort-banner').hidden = !zustand.wohnortWaehlen;
  $('lkarte').classList.toggle('waehlen', !!zustand.wohnortWaehlen);
  $('karte-ringe').setAttribute('aria-pressed', zustand.karteRinge ? 'true' : 'false');
  $('karte-ringe').textContent = 'Ringe: ' + ({ luft: 'Luftlinie', fahrt: 'Fahrzeit' }[zustand.karteRinge] || 'aus');
  schalterZeigen();
  $('karte-strassen').setAttribute('aria-pressed', zustand.karteStrassen ? 'true' : 'false');
  $('karte-verkehr').setAttribute('aria-pressed', zustand.karteVerkehr !== false ? 'true' : 'false');
  $('karte-verkehr').hidden = !VERKEHR;
  $('karte-bilder').hidden = !LK.online;
  [].forEach.call(document.querySelectorAll('[data-kartenbild]'), function (b) { b.setAttribute('aria-pressed', (zustand.karteBild || 'eigen') === b.dataset.kartenbild ? 'true' : 'false'); });
  $('karte-strassen').hidden = !!LK.kachel;
  $('karte-voll').setAttribute('aria-pressed', zustand.karteVoll ? 'true' : 'false');
  $('karte-voll').textContent = zustand.karteVoll ? 'Vollbild beenden' : 'Vollbild';
  $('lkarte').classList.toggle('vollbild', !!zustand.karteVoll);
  document.body.classList.toggle('karte-voll', !!zustand.karteVoll);
  strassenZeigen();
  verkehrZeigen();
  $('karte-hinweis').textContent = 'Zoomen mit Mausrad, zwei Fingern oder + und −. Verdeckte Namen erscheinen beim Antippen oder Heranzoomen.' +
    (LK.kachel ? ' Kartenbild aus dem Netz (' + KACHELN[LK.kachelArt].name + '), mit allen Straßen.' : '') +
    (zustand.karteRinge === 'luft' ? ' Ringe: Luftlinie ab ' + P.wohnort + ' in 100-km-Schritten.' : '') +
    (zustand.karteRinge === 'fahrt' ? ' Ringe: Fahrzeit mit dem Auto ab ' + P.wohnort + ', grob: Luftlinie geteilt durch ' + Math.round(kmProStunde()) +
      ' km je Stunde (Mittel aus den recherchierten Fahrzeiten der Ideen). Berge, Pässe und Umwege verzerren das.' : '');
  kartePunkte();
  infoZeigen();
  seiteZeigen();
  var weit = IDEEN.filter(function (i) { return i.koord && km(P.heimat_koord, i.koord) >= KARTE_MAX_KM; });
  $('karte-weit').innerHTML = weit.length ? 'Weiter weg, nicht im Ausschnitt: ' + weit.map(function (i) {
    return '<button type="button" class="link" data-karte="' + esc(i.id) + '">' + esc(kurztitel(i.titel)) + ' (' + Math.round(km(P.heimat_koord, i.koord) / 10) * 10 + ' km)</button>';
  }).join(', ') : '';
  karteHoehe();
  setTimeout(function () { if (LK.map) { LK.map.invalidateSize(); entwirren(); } }, 0);
};
// Karte bis an den unteren Fensterrand (über der Handy-Leiste), gemessen statt geschätzt: Kopf, Hinweis zum Wohnort und
// Leiste sind je nach Gerät verschieden hoch. Im Vollbild gilt die CSS-Regel.
function karteHoehe() {
  var el = $('lkarte'); if (!el) return;
  if (zustand.karteVoll) { el.style.height = ''; return; }
  var nav = document.querySelector('.nav'), unten = nav && getComputedStyle(nav).position === 'fixed' ? nav.offsetHeight : 0;
  var oben = el.getBoundingClientRect().top + window.scrollY;
  var h = Math.max(420, Math.floor(window.innerHeight - oben - unten - 8));
  if (el.style.height !== h + 'px') { el.style.height = h + 'px'; if (LK.map) LK.map.invalidateSize(); }
}
window.addEventListener('resize', function () { if (zustand.sicht === 'karte') karteHoehe(); });
KLICK.push(function (t) {
  if (t.dataset.wohnortEnde) { zustand.wohnortWaehlen = false; render(); return true; }
  if (t.dataset.ringe) { zustand.karteRinge = { luft: 'fahrt', fahrt: false }[zustand.karteRinge] === undefined ? 'luft' : { luft: 'fahrt', fahrt: false }[zustand.karteRinge]; render(); return true; }
  if (t.dataset.kartenbild) { zustand.karteBild = t.dataset.kartenbild; kartenbildSetzen(); render(); return true; }
  if (t.dataset.strassen) { zustand.karteStrassen = !zustand.karteStrassen; render(); return true; }
  if (t.dataset.verkehr) { zustand.karteVerkehr = zustand.karteVerkehr === false; render(); return true; }
  if (t.dataset.karteInfoZu) { karteInfoSchliessen(); return true; }
  if (t.dataset.vollbild) { zustand.karteVoll = !zustand.karteVoll; render(); return true; }
  return false;
});
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape' && zustand.karteVoll) { zustand.karteVoll = false; render(); }
});
// Vollbild: Knopf in der Karte selbst, damit man auch im Vollbild wieder herauskommt
function vollbildKnopf(map) {
  var K = L.Control.extend({ options: { position: 'topright' }, onAdd: function () {
    var b = L.DomUtil.create('button', 'k-voll-knopf'); b.type = 'button';
    b.title = 'Vollbild'; b.setAttribute('aria-label', 'Vollbild ein oder aus');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
    L.DomEvent.disableClickPropagation(b);
    L.DomEvent.on(b, 'click', function () { zustand.karteVoll = !zustand.karteVoll; render(); });
    return b;
  } });
  new K().addTo(map);
}

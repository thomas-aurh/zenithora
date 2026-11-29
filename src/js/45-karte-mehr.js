/* Karte, Zusatzfunktionen (29.11.): Seitenleiste mit Ideenliste und Filtern, Ortssuche, Anfahrt und Tagesplan als Route,
   Fahrzeit-Ringe, Klima-Färbung je Monat, Vorschläge von Claude als Nadeln, Rückblick „da waren wir“ mit Jahren.
   Alles aus den eingebetteten Daten und dem gemeinsamen Speicher, ohne fremde Dienste (läuft auf claude.ai und ohne Netz). */
var MONAT_KURZ = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
zustand.karteListe = null;      // null = nach Fensterbreite
zustand.karteKlima = null;      // Monat 0–11 oder null
zustand.karteVs = true;         // Vorschläge von Claude als Nadeln
zustand.karteVorschlag = null;  // { f: Ferien-ID, v: Vorschlag-ID }
zustand.karteRueck = false;     // Rückblick
zustand.karteRueckJahr = null;  // Jahr (Zahl), 'frueher' oder null = alle

function listeOffen() { return zustand.karteListe == null ? window.innerWidth >= 900 : zustand.karteListe; }

// Filter der Karte: dieselben wie bei den Ideen (Reisezeit, Art, Anreise, Fahrzeit). Schon Besuchte bleiben auf der
// Karte (grau), damit man sieht, wo man war.
function kartePasst(i) {
  if (zustand.zeit && i.zeiten.indexOf(zustand.zeit) < 0) return false;
  var arten = Object.keys(zustand.arten);
  if (arten.length && !arten.some(function (a) { return i.arten.indexOf(a) >= 0; })) return false;
  if (zustand.anreise && i.anreise.indexOf(zustand.anreise) < 0) return false;
  var fz = fahrt(i).h;
  if (zustand.maxFahrt < 8 && fz != null && fz > zustand.maxFahrt) return false;
  return true;
}

/* ---------- Klima je Monat ---------- */
// Farbe nach Tageshöchstwert: kalt blau, mild türkis, angenehm grün, warm orange, heiß rot
// Feiner im Sommerbereich, damit sich die Ziele im Juli unterscheiden
function klimaFarbe(t) { return t < 10 ? '#4a78c2' : t < 16 ? '#3b9bb0' : t < 20 ? '#3c9a5f' : t < 23 ? '#8fae3a' : t < 26 ? '#d9a62b' : t < 29 ? '#e0702f' : '#c8402f'; }
var KLIMA_STUFEN = [['unter 10°', 5], ['10–15°', 13], ['16–19°', 18], ['20–22°', 21], ['23–25°', 24], ['26–28°', 27], ['ab 29°', 31]];
function klimaWert(i) {
  if (zustand.karteKlima == null || !KLIMA || !KLIMA.orte) return null;
  var k = KLIMA.orte[i.id], m = k && k.monate && k.monate[zustand.karteKlima];
  if (!m) return null;
  return { tag: m[0], nacht: m[1], regen: m[2], farbe: klimaFarbe(m[0]), text: Math.round(m[0]) + '°' };
}

/* ---------- Fahrzeit-Ringe ---------- */
// Luftlinien-km je Stunde Fahrt, als Median aus den recherchierten Fahrzeiten der Auto-Ideen (ab dem Wohnort der Daten)
var KM_PRO_H = null;
function kmProStunde() {
  if (KM_PRO_H) return KM_PRO_H;
  var w = IDEEN.filter(function (i) { return i.koord && i.fahrzeit_h > 0.4 && i.anreise.indexOf('auto') >= 0; })
    .map(function (i) { return km(P0.heimat_koord, i.koord) / i.fahrzeit_h; }).sort(function (a, b) { return a - b; });
  KM_PRO_H = w.length ? w[Math.floor(w.length / 2)] : 70 / 1.3;
  return KM_PRO_H;
}
function ringeZeichnen(g) {
  var heim = P.heimat_koord, art = zustand.karteRinge;
  if (!art) return;
  var schritte = art === 'fahrt' ? [1, 2, 3, 4, 5, 6] : [100, 200, 300, 400, 500];
  schritte.forEach(function (d) {
    var r = art === 'fahrt' ? d * kmProStunde() : d;
    L.circle(heim, { radius: r * 1000, className: 'k-ring' + (art === 'fahrt' ? ' k-ring-fahrt' : ''), interactive: false, fill: false, weight: 1.2 }).addTo(g);
    L.marker([heim[0] + r / 111.2, heim[1]], { interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'k-ring-text', html: '<span>' + (art === 'fahrt' ? '≈ ' + d + ' Std.' : d + ' km') + '</span>', iconSize: [0, 0] }) }).addTo(g);
  });
}

/* ---------- Anfahrt und Tagesplan als Route ---------- */
var PLAENE = {}; // Reise-ID → Tagesplan (einmal geladen, solange die Seite offen ist)
function planFuer(rid) {
  if (zustand.reise === rid && LISTEN) return LISTEN.plan || null;
  if (rid in PLAENE) return PLAENE[rid];
  PLAENE[rid] = null;
  // Einmal lesen und das Abo gleich wieder beenden; kommt die Antwort später (claude.ai), wird die Karte neu gezeichnet
  var fertig = false, sofort = true, stopp = null;
  stopp = abo(listenPfad(rid), function (docs) {
    if (fertig) return; fertig = true;
    PLAENE[rid] = (docs && docs.plan) || null;
    var spaet = !sofort;
    setTimeout(function () {
      if (stopp) stopp();
      if (spaet && PLAENE[rid] && LK.map && zustand.sicht === 'karte' && reiseZuIdee(zustand.karteWahl) === rid) { kartePunkte(); infoZeigen(); }
    }, 0);
  });
  sofort = false;
  return PLAENE[rid];
}
function planTage(w) {
  var rid = reiseZuIdee(w.id), p = rid && planFuer(rid);
  if (!p || !p.tage) return [];
  return p.tage.map(function (t, n) { return { n: n + 1, t: t, k: t.koord }; }).filter(function (x) { return x.k; });
}
function routeZeichnen(g) {
  var w = zustand.karteWahl && IDEE[zustand.karteWahl];
  if (!w || !w.koord || zustand.wohnortWaehlen) return;
  var heim = P.heimat_koord, fz = fahrt(w), d = km(heim, w.koord);
  L.polyline([heim, w.koord], { className: 'k-route', interactive: false, weight: 3, dashArray: '9 7', lineCap: 'round' }).addTo(g);
  var mitte = [(heim[0] + w.koord[0]) / 2, (heim[1] + w.koord[1]) / 2];
  L.marker(mitte, { interactive: false, keyboard: false,
    icon: L.divIcon({ className: 'k-route-text', iconSize: [0, 0],
      html: '<span>' + (fz.h != null ? (fz.geschaetzt ? '≈ ' : '') + esc(stunden(fz.h)) + ' · ' : '') + Math.round(d) + ' km Luftlinie</span>' }) }).addTo(g);
  var tage = planTage(w);
  if (!tage.length) return;
  var punkte = [w.koord].concat(tage.map(function (x) { return x.k; }));
  L.polyline(punkte, { className: 'k-route-tage', interactive: false, weight: 2.5, lineJoin: 'round' }).addTo(g);
  // Tage am selben Ort teilen sich eine Marke („1–3“)
  var orte = [];
  tage.forEach(function (x) {
    var o = orte.filter(function (y) { return km(y.k, x.k) < 1; })[0];
    if (o) o.tage.push(x); else orte.push({ k: x.k, tage: [x] });
  });
  orte.forEach(function (o) {
    var nr = o.tage.length > 1 ? o.tage[0].n + '–' + o.tage[o.tage.length - 1].n : String(o.tage[0].n);
    var text = o.tage.map(function (x) { return 'Tag ' + x.n + (x.t.datum ? ' (' + datum(x.t.datum) + ')' : '') + ': ' + (x.t.titel || x.t.ort || ''); }).join('<br>');
    L.marker(o.k, { keyboard: false, zIndexOffset: 900, icon: L.divIcon({ className: 'k-tag', html: '<span>' + esc(nr) + '</span>', iconSize: [nr.length > 2 ? 34 : 22, 22] }) })
      .bindTooltip(text + '<br><span class="leise">Entwurf von Claude, ungeprüft</span>', { direction: 'top', className: 'k-text k-text-klein', offset: [0, -10] }).addTo(g);
  });
}
function routeZeile(w) {
  var rid = reiseZuIdee(w.id);
  if (!rid) return '';
  var n = planTage(w).length;
  return '<p class="leise klein">' + (n ? 'Tagesplan auf der Karte: ' + n + ' Tage mit Ort (Entwurf von Claude, ungeprüft).'
    : 'Noch kein Tagesplan mit Orten. In der Reise unter „Tagesplan“ entwerfen, dann zeigt die Karte die Tage.') + '</p>';
}

/* ---------- Vorschläge von Claude als Nadeln ---------- */
function alleVorschlaege() {
  var l = [];
  Object.keys(VORSCHLAEGE || {}).forEach(function (fid) {
    var d = VORSCHLAEGE[fid], f = F.ferien.filter(function (x) { return x.id === fid; })[0];
    (d && d.ideen || []).forEach(function (v) { if (v.koord) l.push({ f: fid, ferien: f, v: v }); });
  });
  return l;
}
function vorschlagGewaehlt() {
  var s = zustand.karteVorschlag;
  if (!s) return null;
  return alleVorschlaege().filter(function (x) { return x.f === s.f && x.v.id === s.v; })[0] || null;
}
var VS_ICON = null;
function vorschlaegeZeichnen(g) {
  if (!zustand.karteVs) return;
  var gew = zustand.karteVorschlag;
  alleVorschlaege().forEach(function (x) {
    var an = gew && gew.f === x.f && gew.v === x.v.id;
    var m = L.marker(x.v.koord, { keyboard: false, riseOnHover: true, zIndexOffset: an ? 600 : 150, title: x.v.titel + ' (Vorschlag von Claude)',
      icon: L.divIcon({ className: 'k-vs' + (an ? ' gewaehlt' : '') + (x.v.gemerkt ? ' gemerkt' : ''), iconSize: [22, 22], html: '<span>✦</span>' }) })
      .bindTooltip(x.v.titel, { direction: 'right', className: 'k-text k-text-vs', offset: [10, 0] });
    m.on('click', function () {
      zustand.karteVorschlag = an ? null : { f: x.f, v: x.v.id }; zustand.karteWahl = null;
      kartePunkte(); infoZeigen(); seiteZeigen();
    });
    m.addTo(g);
  });
}
function vorschlagInfoHtml(x) {
  var v = x.v, unter = [v.region, LAND[v.land] || v.land, v.dauer, v.fahrzeit_h != null ? '≈ ' + stunden(v.fahrzeit_h) + (v.anreise === 'flug' ? ' mit Flug' : ' Fahrt') : ''].filter(Boolean).map(esc).join(' · ');
  return '<div class="karte-info"><div><b><span class="funke" aria-hidden="true">✦</span>' + esc(v.titel) + '</b>' +
    '<div class="leise">' + unter + (unter ? ' · ' : '') + Math.round(km(P.heimat_koord, v.koord)) + ' km Luftlinie</div>' +
    '<div class="leise klein">Vorschlag von Claude für ' + esc(x.ferien ? x.ferien.name + ' ' + x.ferien.von.slice(0, 4) : 'die Ferien') + ', ungeprüft (Claude hat nicht im Netz gesucht).</div>' +
    (v.warum ? '<p class="klein">' + esc(v.warum) + '</p>' : '') + '</div>' +
    '<div class="knoepfe"><button type="button" data-vs-zeigen="' + esc(x.f) + '">Bei den Ferien ansehen</button>' +
    '<a class="knopf-link gug" href="' + gugLink(v.koord, v.titel) + '" target="_blank" rel="noopener">Gipfel &amp; Gasse</a>' +
    '<a class="knopf-link" href="' + osmLink(v.koord, 11) + '" target="_blank" rel="noopener">OpenStreetMap</a>' +
    '<button type="button" class="leise-knopf" data-karte-info-zu="1" aria-label="Info schließen">Schließen</button></div>' +
    anreiseZeile(v) + '</div>';
}

/* ---------- Rückblick: da waren wir ---------- */
function rueckOrte() {
  var l = [];
  (P.besucht || []).forEach(function (b) {
    (b.orte || []).forEach(function (o) { var k = P.orte_koord[o] || b.koord; if (k) l.push({ ort: o, k: k, jahr: b.jahr || null, zeit: b.zeit || '' }); });
  });
  return l;
}
function rueckJahre() {
  var j = [];
  rueckOrte().forEach(function (o) { var x = o.jahr || 'frueher'; if (j.indexOf(x) < 0) j.push(x); });
  return j.sort(function (a, b) { return (b === 'frueher' ? 0 : b) - (a === 'frueher' ? 0 : a); });
}
function rueckPasst(o) { return zustand.karteRueckJahr == null || (o.jahr || 'frueher') === zustand.karteRueckJahr; }
// Farbe je Jahr: das jüngste kräftig, ältere blasser
function rueckFarbe(jahr) {
  var j = rueckJahre().filter(function (x) { return x !== 'frueher'; }), n = jahr ? j.indexOf(jahr) : -1;
  return ['#c0542f', '#d98a2b', '#8c7a3a', '#6b7f5c', '#5f7484'][n] || '#7d7a72';
}
function besuchtZeichnen(g) {
  var heim = P.heimat_koord;
  if (!zustand.karteRueck) {
    Object.keys(P.orte_koord).forEach(function (n) {
      var b = (P.besucht || []).filter(function (x) { return (x.orte || []).indexOf(n) >= 0; })[0];
      var wann = b && b.jahr ? ' (' + (b.zeit ? b.zeit + ' ' : '') + b.jahr + ')' : '';
      L.marker(P.orte_koord[n], { icon: L.divIcon({ className: 'k-besucht', html: '<i></i>', iconSize: [12, 12] }), keyboard: false, title: 'Da waren wir: ' + n + wann })
        .bindTooltip('Da waren wir: ' + n + wann, { direction: 'top', className: 'k-text k-text-klein', offset: [0, -4] }).addTo(g);
    });
    return;
  }
  rueckOrte().filter(rueckPasst).forEach(function (o) {
    var f = rueckFarbe(o.jahr), jahr = o.jahr ? String(o.jahr) : 'früher';
    L.polyline([heim, o.k], { className: 'k-rueck-linie', interactive: false, weight: 1.6, color: f, opacity: 0.55 }).addTo(g);
    L.marker(o.k, { keyboard: false, zIndexOffset: 800, title: o.ort + ', ' + o.zeit + ' ' + jahr,
      icon: L.divIcon({ className: 'k-rueck', html: '<i style="background:' + f + '"></i><span class="k-stadt p3">' + esc(o.ort) + ' ’' + esc(o.jahr ? String(o.jahr).slice(2) : '–') + '</span>', iconSize: [14, 14] }) })
      .bindTooltip(esc(o.ort) + '<br>' + esc(o.zeit) + ' ' + esc(jahr) + ' · ' + Math.round(km(heim, o.k)) + ' km Luftlinie', { direction: 'top', className: 'k-text k-text-klein', offset: [0, -6] })
      .on('click', function () { LK.map.flyTo(o.k, Math.max(LK.map.getZoom(), 7.5)); })
      .addTo(g);
  });
}

/* ---------- Ortssuche ---------- */
// Sucht in den Daten der Seite: Ideen (Titel, Region, Stationen), Vorschläge, besuchte Orte, Städte, Bahnhöfe, Flughäfen
function normal(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss'); }
function sucheTreffer(q) {
  q = normal(q).trim();
  if (q.length < 2) return [];
  var t = [], hat = function (s) { return normal(s).indexOf(q) >= 0; };
  IDEEN.forEach(function (i) {
    if (!i.koord) return;
    if (hat(i.titel) || hat(i.region) || hat(i.karte_name) || (i.stationen || []).some(function (s) { return hat(s.ort); }))
      t.push({ art: 'Idee', name: i.titel, k: i.koord, idee: i.id, rang: hat(i.titel) ? 0 : 1 });
  });
  alleVorschlaege().forEach(function (x) { if (hat(x.v.titel) || hat(x.v.region)) t.push({ art: 'Vorschlag von Claude', name: x.v.titel, k: x.v.koord, vs: { f: x.f, v: x.v.id }, rang: 2 }); });
  Object.keys(P.orte_koord).forEach(function (n) { if (hat(n)) t.push({ art: 'Da waren wir', name: n, k: P.orte_koord[n], rang: 3 }); });
  Object.keys(P.orientierung || {}).forEach(function (n) { if (hat(n) && !P.orte_koord[n]) t.push({ art: 'Stadt', name: n, k: P.orientierung[n], rang: 4 }); });
  if (VERKEHR) {
    VERKEHR.bahnhoefe.forEach(function (b) { if (hat(b[0])) t.push({ art: 'Bahnhof', name: b[0], k: [b[1], b[2]], rang: 5 }); });
    VERKEHR.flughaefen.forEach(function (f) { if (hat(f[1]) || normal(f[0]) === q) t.push({ art: 'Flughafen', name: f[1] + ' (' + f[0] + ')', k: [f[2], f[3]], rang: 6 }); });
  }
  return t.sort(function (a, b) { return a.rang - b.rang; }).slice(0, 12);
}
var SUCH_TREFFER = [];
function sucheZeigen() {
  var el = $('karte-treffer'), q = $('karte-suche') ? $('karte-suche').value : '';
  if (!el) return;
  SUCH_TREFFER = sucheTreffer(q);
  el.innerHTML = q.trim().length < 2 ? '' : SUCH_TREFFER.length
    ? '<ul class="seite-liste">' + SUCH_TREFFER.map(function (x, n) {
      return '<li><button type="button" class="seite-eintrag" data-such-treffer="' + n + '"><b>' + esc(x.name) + '</b><span class="leise">' + esc(x.art) +
        ' · ' + Math.round(km(P.heimat_koord, x.k)) + ' km</span></button></li>';
    }).join('') + '</ul>'
    : '<p class="hinweis klein">Nichts gefunden. Gesucht wird in den Ideen, Vorschlägen, besuchten Orten, großen Städten, Bahnhöfen und Flughäfen dieser Seite (ohne Netz, kein Ortsverzeichnis).</p>';
}
function zuOrt(k, zoom) { if (LK.map) LK.map.flyTo(k, Math.max(LK.map.getZoom(), zoom || 8), { duration: 0.8 }); }
function suchMarke(x) {
  if (LK.such) { LK.map.removeLayer(LK.such); LK.such = null; }
  LK.such = L.marker(x.k, { interactive: false, keyboard: false, zIndexOffset: 1200, icon: L.divIcon({ className: 'k-such', html: '<i></i>', iconSize: [26, 26] }) })
    .bindTooltip(esc(x.name), { permanent: true, direction: 'top', className: 'k-text k-text-klein', offset: [0, -12] }).addTo(LK.map);
}

/* ---------- Seitenleiste ---------- */
function seiteGeruest() {
  return '<div class="seite-kopf"><label for="karte-suche" class="nur-sr">Ort suchen</label>' +
    '<input id="karte-suche" type="search" placeholder="Ort suchen, z. B. Verona, MUC" autocomplete="off">' +
    '<button type="button" class="leise-knopf" data-karte-liste="1" aria-label="Liste schließen">✕</button></div>' +
    '<div id="karte-treffer" aria-live="polite"></div><div id="karte-seite-inhalt"></div>';
}
function schalterZeigen() {
  var offen = listeOffen();
  $('karte-liste').setAttribute('aria-pressed', String(offen));
  $('karte-seite').hidden = !offen;
  document.querySelector('.karte-flaeche').classList.toggle('mit-liste', offen);
  var oben = document.querySelector('.karte-oben');
  $('karte-seite').style.top = window.innerWidth < 900 && oben ? (oben.offsetTop + oben.offsetHeight + 8) + 'px' : '';
  var sel = $('karte-klima');
  if (sel && !sel.options.length) {
    sel.innerHTML = '<option value="">Klima: aus</option>' + MONAT_KURZ.map(function (m, n) { return '<option value="' + n + '">Klima ' + m + '</option>'; }).join('');
  }
  if (sel) { sel.value = zustand.karteKlima == null ? '' : String(zustand.karteKlima); sel.closest('label').hidden = !KLIMA; sel.closest('label').setAttribute('aria-pressed', String(zustand.karteKlima != null)); }
  var vsAnz = alleVorschlaege().length;
  $('karte-vs').hidden = !vsAnz;
  $('karte-vs').setAttribute('aria-pressed', String(!!zustand.karteVs));
  $('karte-vs').textContent = '✦ Claude (' + vsAnz + ')';
  $('karte-rueck').setAttribute('aria-pressed', String(!!zustand.karteRueck));
  $('lkarte').classList.toggle('rueckblick', !!zustand.karteRueck);
  var leg = $('karte-klima-legende');
  leg.hidden = zustand.karteKlima == null;
  leg.innerHTML = zustand.karteKlima == null ? '' : '<b>' + MONAT_LANG[zustand.karteKlima] + ', Tageshöchstwert</b>' +
    KLIMA_STUFEN.map(function (s) { return '<span><i style="background:' + klimaFarbe(s[1]) + '"></i>' + s[0] + '</span>'; }).join('') +
    '<span class="leise">Mittel 2015–2024, Rasterdaten; grau: keine Daten</span>';
}
function seiteZeigen() {
  var el = $('karte-seite-inhalt');
  if (!el || $('karte-seite').hidden) return;
  if (zustand.karteRueck) { el.innerHTML = rueckListe(); return; }
  var mitIdeen = {};
  Object.keys(ZEITEN).forEach(function (z) { if (z === zustand.zeit || IDEEN.some(function (i) { return i.zeiten.indexOf(z) >= 0; })) mitIdeen[z] = ZEITEN[z]; });
  var chipsHtml = function (map, an, typ) {
    return Object.keys(map).map(function (k) { return '<button type="button" class="chip" data-' + typ + '="' + k + '" aria-pressed="' + an(k) + '">' + esc(map[k]) + '</button>'; }).join('');
  };
  var ideen = IDEEN.filter(function (i) { return i.koord && kartePasst(i); });
  var sortWert = function (i) { var k = klimaWert(i); return k ? -k.tag : (fahrt(i).h != null ? fahrt(i).h : 99); };
  ideen.sort(function (a, b) { return sortWert(a) - sortWert(b); });
  var n = (zustand.zeit ? 1 : 0) + Object.keys(zustand.arten).length + (zustand.anreise ? 1 : 0) + (zustand.maxFahrt < 8 ? 1 : 0);
  el.innerHTML = '<details class="seite-filter"' + (n ? ' open' : '') + '><summary>Filter' + (n ? ' <span class="filter-zahl">' + n + ' aktiv</span>' : '') + '</summary>' +
    '<div class="seite-gruppe"><span class="etikett">Wann</span>' + chipsHtml(mitIdeen, function (k) { return zustand.zeit === k; }, 'zeit') + '</div>' +
    '<div class="seite-gruppe"><span class="etikett">Art</span>' + chipsHtml(ARTEN, function (k) { return !!zustand.arten[k]; }, 'art') + '</div>' +
    '<div class="seite-gruppe"><label for="karte-fahrt" class="etikett">Fahrzeit ' + (zustand.maxFahrt >= 8 ? 'egal' : 'bis ' + esc(stunden(zustand.maxFahrt))) + '</label>' +
    '<input id="karte-fahrt" type="range" min="1" max="8" step="0.5" value="' + zustand.maxFahrt + '"></div>' +
    (n ? '<button type="button" class="link" data-karte-filter-weg="1">Filter zurücksetzen</button>' : '') + '</details>' +
    '<p class="leise klein seite-zahl">' + ideen.length + ' von ' + IDEEN.filter(function (i) { return i.koord; }).length + ' Ideen' +
    (zustand.karteKlima != null ? ', die wärmsten im ' + MONAT_LANG[zustand.karteKlima] + ' zuerst' : ', nach Fahrzeit') + '</p>' +
    '<ul class="seite-liste">' + ideen.map(function (i) {
      var fz = fahrt(i), kt = klimaWert(i), bl = bilanz(i.id), rid = reiseZuIdee(i.id);
      var punkt = rid ? 'geplant' : bl.punkte > 0 ? 'gemerkt' : besuchtTreffer(i) ? 'schon-da' : '';
      return '<li><button type="button" class="seite-eintrag' + (zustand.karteWahl === i.id ? ' an' : '') + '" data-karte-flug="' + esc(i.id) + '">' +
        '<i class="seite-punkt ' + punkt + '"' + (kt ? ' style="background:' + kt.farbe + '"' : '') + '></i>' +
        '<b>' + esc(i.karte_name || kurztitel(i.titel)) + '</b><span class="leise">' + esc(i.region) +
        (fz.h != null ? ' · ' + (fz.geschaetzt ? '≈ ' : '') + esc(stunden(fz.h)) : '') + (kt ? ' · ' + kt.text + ' / ' + Math.round(kt.nacht) + '°' : '') + '</span></button></li>';
    }).join('') + '</ul>' +
    (alleVorschlaege().length ? '<p class="leise klein">✦ ' + alleVorschlaege().length + ' Vorschläge von Claude auf der Karte (ungeprüft), Schalter „✦ Claude“.</p>' : '');
}
function rueckListe() {
  var orte = rueckOrte(), jahre = rueckJahre();
  if (!orte.length) return '<p class="hinweis">Noch keine besuchten Orte mit Koordinate. Unter „Familie“ eintragen oder im Rückblick einer Reise „Ins Archiv übernehmen“.</p>';
  var weit = orte.slice().sort(function (a, b) { return km(P.heimat_koord, b.k) - km(P.heimat_koord, a.k); })[0];
  var html = '<h3 class="seite-titel">Da waren wir</h3>' +
    '<p class="leise klein">' + orte.length + ' Orte in ' + jahre.filter(function (j) { return j !== 'frueher'; }).length + ' Jahren · am weitesten: ' + esc(weit.ort) + ' (' + Math.round(km(P.heimat_koord, weit.k)) + ' km)</p>' +
    '<div class="seite-gruppe"><button type="button" class="chip" data-rueck-jahr="" aria-pressed="' + (zustand.karteRueckJahr == null) + '">alle</button>' +
    jahre.map(function (j) { return '<button type="button" class="chip" data-rueck-jahr="' + j + '" aria-pressed="' + (zustand.karteRueckJahr === j) + '">' + (j === 'frueher' ? 'früher' : j) + '</button>'; }).join('') + '</div>';
  jahre.forEach(function (j) {
    if (zustand.karteRueckJahr != null && zustand.karteRueckJahr !== j) return;
    var im = orte.filter(function (o) { return (o.jahr || 'frueher') === j; });
    html += '<h4 class="seite-jahr"><i style="background:' + rueckFarbe(j === 'frueher' ? null : j) + '"></i>' + (j === 'frueher' ? 'früher' : j) + '</h4><ul class="seite-liste">' +
      im.map(function (o) {
        var n = orte.indexOf(o);
        return '<li><button type="button" class="seite-eintrag" data-rueck-ort="' + n + '"><b>' + esc(o.ort) + '</b><span class="leise">' + esc(o.zeit) + ' · ' + Math.round(km(P.heimat_koord, o.k)) + ' km</span></button></li>';
      }).join('') + '</ul>';
  });
  return html;
}

// Karte so ausrichten, dass alle gezeigten besuchten Orte und das Zuhause drin sind
function rueckZeigen() {
  if (!LK.map) return;
  var k = rueckOrte().filter(rueckPasst).map(function (o) { return o.k; });
  if (!k.length) return;
  var links = listeOffen() && window.innerWidth >= 900 ? 330 : 30;
  LK.map.flyToBounds(L.latLngBounds(k.concat([P.heimat_koord])), { paddingTopLeft: [links, 70], paddingBottomRight: [40, 40], maxZoom: 8, duration: 0.8 });
}

/* ---------- Bedienung ---------- */
document.addEventListener('input', function (ev) { if (ev.target.id === 'karte-suche') sucheZeigen(); });
document.addEventListener('keydown', function (ev) {
  if (ev.target.id === 'karte-suche' && ev.key === 'Enter' && SUCH_TREFFER.length) { ev.preventDefault(); trefferWaehlen(SUCH_TREFFER[0]); }
});
function trefferWaehlen(x) {
  if (x.idee) { zustand.karteWahl = x.idee; zustand.karteVorschlag = null; }
  else if (x.vs) { zustand.karteVorschlag = x.vs; zustand.karteWahl = null; zustand.karteVs = true; }
  else suchMarke(x);
  if (x.idee || x.vs) { if (LK.such) { LK.map.removeLayer(LK.such); LK.such = null; } kartePunkte(); infoZeigen(); seiteZeigen(); schalterZeigen(); }
  zuOrt(x.k, 8);
  if (window.innerWidth < 900) { zustand.karteListe = false; schalterZeigen(); }
}
AENDERUNG.push(function (el, ev) {
  if (el.id === 'karte-klima') { zustand.karteKlima = el.value === '' ? null : Number(el.value); render(); return true; }
  if (el.id === 'karte-fahrt' && ev.type === 'change') { zustand.maxFahrt = Number(el.value); render(); return true; }
  if (el.id === 'karte-fahrt') { var l = el.parentNode.querySelector('label'); if (l) l.textContent = 'Fahrzeit ' + (Number(el.value) >= 8 ? 'egal' : 'bis ' + stunden(Number(el.value))); return true; }
  return false;
});
KLICK.push(function (t) {
  if (t.dataset.karteListe) {
    zustand.karteListe = !listeOffen(); schalterZeigen(); seiteZeigen();
    setTimeout(function () { if (LK.map) { LK.map.invalidateSize(); entwirren(); } }, 0);
    return true;
  }
  if (t.dataset.karteVs) { zustand.karteVs = !zustand.karteVs; if (!zustand.karteVs) zustand.karteVorschlag = null; render(); return true; }
  if (t.dataset.karteRueck) {
    zustand.karteRueck = !zustand.karteRueck;
    if (zustand.karteRueck) { zustand.karteWahl = null; zustand.karteVorschlag = null; if (zustand.karteListe == null) zustand.karteListe = true; }
    render(); if (zustand.karteRueck) rueckZeigen(); return true;
  }
  if (t.dataset.rueckJahr !== undefined) { var j = t.dataset.rueckJahr; zustand.karteRueckJahr = j === '' ? null : j === 'frueher' ? 'frueher' : Number(j); render(); rueckZeigen(); return true; }
  if (t.dataset.rueckOrt) { var o = rueckOrte()[Number(t.dataset.rueckOrt)]; if (o) { suchMarke({ name: o.ort + ' ’' + (o.jahr ? String(o.jahr).slice(2) : '–'), k: o.k }); zuOrt(o.k, 7.5); } return true; }
  if (t.dataset.karteFlug) {
    var i = IDEE[t.dataset.karteFlug];
    if (i) trefferWaehlen({ idee: i.id, k: i.koord });
    return true;
  }
  if (t.dataset.suchTreffer) { var x = SUCH_TREFFER[Number(t.dataset.suchTreffer)]; if (x) trefferWaehlen(x); return true; }
  if (t.dataset.karteFilterWeg) { zustand.zeit = null; zustand.arten = {}; zustand.anreise = null; zustand.maxFahrt = 8; render(); return true; }
  if (t.dataset.vsZeigen) { zustand.sicht = 'ferien'; zustand.vorschlagOffen = t.dataset.vsZeigen; merkAnsicht(); render(); window.scrollTo(0, 0); return true; }
  return false;
});
window.addEventListener('resize', function () { if (zustand.sicht === 'karte' && $('karte-seite') && zustand.karteListe == null) { schalterZeigen(); seiteZeigen(); } });

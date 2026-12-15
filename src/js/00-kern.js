/* Kern: Daten, Hilfsfunktionen, Zustand und der Speicher (gemeinsam auf claude.ai, sonst im Browser). */
var D = JSON.parse(document.getElementById('daten').textContent);
var F = D.ferien, KARTE = D.karte, RELIEF = D.relief || null, STRASSEN = D.strassen || null, VERKEHR = D.verkehr || null, BAHN = D.bahn || null;
var FERIEN_GRUND = JSON.parse(JSON.stringify(D.ferien.ferien));
// Inhalte der Familie (Ideen, Grund-Profil, Vorlagen, Klima, eigene Angaben zu Ferien) stehen nicht im öffentlichen
// Repo. Sie kommen nach der Anmeldung aus Supabase (inhalteAnwenden), für Tests eingebettet (D.inhalte).
var P0, IDEEN = [], V, KLIMA = null, INHALTE_DA = false;
var PROFIL_LEER = { familie: '', wohnort: 'Wohnort', heimat_koord: [48.14, 11.58], personen: [], mag: [], rahmen: [], max_fahrzeit_h: 6, besucht: [], sperrwoerter: [], orte_koord: {} };
var VORLAGEN_LEER = { todos: [], packen: [] };
var IDEE = {};
function inhalteAnwenden(inh) {
  inh = inh || {};
  INHALTE_DA = !!(inh.ideen && inh.ideen.length);
  P0 = Object.assign({}, PROFIL_LEER, inh.profil || {});
  P0.orientierung = Object.assign({}, D.orientierung || {}, P0.orientierung || {});
  P0.orte_koord = P0.orte_koord || {};
  IDEEN.length = 0; (inh.ideen || []).forEach(function (i) { IDEEN.push(i); });
  IDEE = {}; IDEEN.forEach(function (i) { IDEE[i.id] = i; });
  V = inh.vorlagen || VORLAGEN_LEER;
  KLIMA = inh.klima || null;
  KM_PRO_H = null; // Fahrzeit-Ringe neu eichen (45-karte-mehr.js)
  // eigene Angaben zu Ferien (früheste Abreise, Hinweise) über die öffentlichen Termine legen
  F.ferien = FERIEN_GRUND.map(function (f) { return Object.assign({}, f, (inh.ferien_eigen || {})[f.id] || {}); });
  profilAnwenden(typeof PROFIL_EIGEN !== 'undefined' ? PROFIL_EIGEN : null);
}
// Profil: Grundstand aus den Inhalten (P0), in der App geänderte Felder liegen im gemeinsamen Speicher (profil/familie).
var P = {};
var PROFIL_FELDER = ['familie', 'wohnort', 'heimat_koord', 'personen', 'mag', 'rahmen', 'max_fahrzeit_h', 'besucht'];
function profilAnwenden(eigen) {
  P = JSON.parse(JSON.stringify(P0));
  if (eigen) PROFIL_FELDER.forEach(function (k) { if (eigen[k] != null) P[k] = JSON.parse(JSON.stringify(eigen[k])); });
  P.orte_koord = Object.assign({}, P0.orte_koord);
  (P.besucht || []).forEach(function (b) { if (b.koord) (b.orte || []).forEach(function (o) { if (!P.orte_koord[o]) P.orte_koord[o] = b.koord; }); });
}
var ZEITEN = { weihnachten: 'Weihnachten', fasching: 'Fasching', ostern: 'Ostern', pfingsten: 'Pfingsten', sommer: 'Sommer', allerheiligen: 'Allerheiligen', wochenende: 'Wochenende' };
var ARTEN = { stadt: 'Stadt', berg: 'Berg', see: 'See', natur: 'Natur', erlebnis: 'Erlebnis', familie: 'Familie', wellness: 'Wellness' };
var ANREISE = { auto: 'Auto', bahn: 'Bahn', flug: 'Flug', bus: 'Bus' };
var TRUBEL = { 1: 'ruhig', 2: 'etwas Betrieb', 3: 'voll' };
var KOSTEN = { 1: 'günstig', 2: 'mittel', 3: 'teuer' };
var LAND = { DE: 'Deutschland', AT: 'Österreich', CH: 'Schweiz', IT: 'Italien', FR: 'Frankreich', SI: 'Slowenien', CZ: 'Tschechien', HR: 'Kroatien', LI: 'Liechtenstein', ES: 'Spanien' };
var STATUS = { idee: 'Idee', favorit: 'Favorit', gebucht: 'Gebucht', vorbei: 'Vorbei' };
var WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

var zustand = {
  sicht: 'ideen', zeit: null, arten: {}, anreise: null, maxFahrt: 8, sort: 'passend',
  reise: null, reiseTab: 'ueberblick', loeschFrage: false, gepacktAus: false, karteWahl: null, ferienWahl: null, besuchteZeigen: false, wohnortWaehlen: false, karteRinge: false, karteStrassen: true, karteVoll: false, karteBild: null, vorschlagOffen: null, buchungBearbeiten: null, packText: false, kind: false, suche: '', sicherung: null
};
try {
  var gemerkt = JSON.parse(localStorage.getItem('zenithora.ansicht') || localStorage.getItem('urlaubskompass.ansicht') || 'null');
  if (gemerkt) { zustand.sort = gemerkt.sort || 'passend'; zustand.sicht = gemerkt.sicht || 'ideen'; zustand.reise = gemerkt.reise || null; }
} catch (e) {}
function merkAnsicht() {
  try { localStorage.setItem('zenithora.ansicht', JSON.stringify({ sort: zustand.sort, sicht: zustand.sicht, reise: zustand.reise })); } catch (e) {}
}

/* ---------- Hilfen ---------- */
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function kopie(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
function neueId(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function isoVon(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function heuteIso() { return isoVon(new Date()); }
function plusTage(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoVon(d); }
function tageZwischen(a, b) { return Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5); }
function datum(iso) { if (!iso) return ''; var t = iso.split('-'); return Number(t[2]) + '.' + Number(t[1]) + '.'; }
function datumLang(iso) { return iso ? datum(iso) + iso.slice(0, 4) : ''; }
function wochentag(iso) { return WOCHENTAG[new Date(iso + 'T12:00:00').getDay()]; }
function euro(n) { return (Math.round(n * 100) / 100).toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €'; }
function stunden(h) {
  if (h == null) return '–';
  var g = Math.floor(h), r = h - g;
  return (g ? g : '') + (r >= 0.5 ? '½' : '') + (g === 0 && r < 0.5 ? '0' : '') + ' Std.';
}
function kurztitel(t) { return String(t).split(/[+:(]/)[0].trim(); }
function km(a, b) {
  var r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 12742 * Math.asin(Math.sqrt(h));
}
// Fahrzeit: recherchiert ab dem Wohnort der Daten; bei anderem Wohnort grob geschätzt aus der Luftlinie (Umweg 1,3, 70 km/h)
function fahrt(i) {
  var gleich = km(P.heimat_koord, P0.heimat_koord) < 8;
  if (gleich || !i.koord) return { h: i.fahrzeit_h, geschaetzt: false };
  if (i.anreise.indexOf('auto') < 0) return { h: null, geschaetzt: false };
  return { h: Math.max(0.5, Math.round(km(P.heimat_koord, i.koord) * 1.3 / 70 * 2) / 2), geschaetzt: true };
}
// Schon besucht? Ort aus „Da waren wir“ im Titel oder in den Stationen der Idee
function besuchtTreffer(i) {
  var text = (i.titel + ' ' + (i.stationen || []).map(function (s) { return s.ort; }).join(' ')).toLowerCase();
  var orte = [];
  (P.besucht || []).forEach(function (b) { (b.orte || []).forEach(function (o) { orte.push(o); }); });
  for (var n = 0; n < orte.length; n++) {
    var o = orte[n].toLowerCase();
    if (o.length > 2 && new RegExp('(^|[^a-zäöüß])' + o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-zäöüß])').test(text)) return orte[n];
  }
  return null;
}
// Nächster großer Bahnhof und Flughafen zu einer Koordinate (Luftlinie), aus verkehr.json
function naechster(liste, k, lat, lon) {
  var best = null;
  (liste || []).forEach(function (x) { var d = km(k, [x[lat], x[lon]]); if (!best || d < best.km) best = { x: x, km: d }; });
  return best;
}
function anreiseZeile(i) {
  if (!VERKEHR || !i || !i.koord) return '';
  var b = naechster(VERKEHR.bahnhoefe, i.koord, 1, 2), f = naechster(VERKEHR.flughaefen, i.koord, 2, 3);
  var teile = [];
  if (b) teile.push('Großer Bahnhof: ' + esc(b.x[0]) + ' (' + Math.round(b.km) + ' km)');
  if (f) teile.push('Flughafen: ' + esc(f.x[1]) + ' ' + esc(f.x[0]) + ' (' + Math.round(f.km) + ' km)');
  return teile.length ? '<p class="leise anreise-naechst">' + teile.join(' · ') + ' <span class="klein">Luftlinie, nächster Knoten; die Bahn hält oft näher</span></p>' : '';
}
// Gipfel & Gasse (Tourenplaner, eigenes Repo): Ort-Link öffnet die Karte dort mit Markierung und Namen
var GUG = 'https://thomas-aurh.github.io/gipfel-und-gasse/';
function gugLink(k, name) { return GUG + '#ort-' + k[0].toFixed(5) + '_' + k[1].toFixed(5) + (name ? '~' + encodeURIComponent(name) : ''); }
function osmLink(k, z) { return 'https://www.openstreetmap.org/?mlat=' + k[0] + '&mlon=' + k[1] + '#map=' + (z || 11) + '/' + k[0] + '/' + k[1]; }
var meldTimer;
function melde(text, ms) {
  var m = $('meldung'); m.textContent = text; m.hidden = false;
  clearTimeout(meldTimer); meldTimer = setTimeout(function () { m.hidden = true; }, ms || 4000);
}

/* ---------- Speicher ----------
   Sammlungen werden abonniert (abo), Dokumente gesetzt (setze), zusammengeführt (aendere) oder gelöscht (weg).
   Auf claude.ai liegt alles im gemeinsamen Speicher des Artifacts, sonst im localStorage dieses Browsers. */
var S = { art: 'lokal', ich: 'ich', schreiben: true, db: null, user: null, sample: null, downloads: null, namen: {} };
var lokaleAbos = {};
// Browser-Speicher: Schlüssel zt:<pfad>; ältere Stände unter uk:<pfad> (Name Urlaubskompass) werden beim Lesen übernommen.
function lokalLies(pfad) { try { return JSON.parse(localStorage.getItem('zt:' + pfad) || localStorage.getItem('uk:' + pfad) || '{}'); } catch (e) { return {}; } }
function lokalSchreib(pfad, docs) {
  try { localStorage.setItem('zt:' + pfad, JSON.stringify(docs)); } catch (e) { speicherVoll(e); }
  (lokaleAbos[pfad] || []).forEach(function (cb) { cb(kopie(docs)); });
}
// Speicher im Gerät voll (localStorage, je nach Browser etwa 5 MB): einmal je Start sagen, was das heißt
var speicherVollGemeldet = false;
function speicherVoll(e) {
  if (speicherVollGemeldet || typeof document === 'undefined') return;
  speicherVollGemeldet = true;
  if (typeof console !== 'undefined') console.warn('Speicher im Gerät voll', e);
  // etwas später, damit die Meldung zur Änderung selbst („Gemerkt …“) sie nicht gleich überdeckt
  setTimeout(function () { melde(S.art === 'supabase'
    ? 'Der Speicher im Gerät ist voll. Was noch nicht abgeglichen ist, geht beim Schließen verloren: Zenithora mit Netz offen lassen, bis oben „abgeglichen“ steht.'
    : 'Der Speicher im Browser ist voll: Änderungen sind nach dem Schließen weg. Familie → Sicherung → Als Datei speichern.', 12000); }, 300);
}
function abo(pfad, cb) {
  if (S.art === 'supabase') return sbAbo(pfad, cb);
  if (S.art === 'lokal') {
    (lokaleAbos[pfad] = lokaleAbos[pfad] || []).push(cb);
    cb(lokalLies(pfad));
    return function () { lokaleAbos[pfad] = (lokaleAbos[pfad] || []).filter(function (f) { return f !== cb; }); };
  }
  return S.db.collection(pfad).onSnapshot(function (snap) {
    var docs = {};
    snap.docs.forEach(function (d) { if (d.exists) docs[d.id] = d.data(); });
    cb(docs, snap.metadata);
  }, function () { cb(null); });
}
function mische(ziel, patch) {
  Object.keys(patch).forEach(function (k) {
    var v = patch[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && ziel[k] && typeof ziel[k] === 'object' && !Array.isArray(ziel[k])) mische(ziel[k], v);
    else ziel[k] = kopie(v);
  });
  return ziel;
}
var ketten = {};
function inReihe(schluessel, fn) {
  ketten[schluessel] = (ketten[schluessel] || Promise.resolve()).then(fn).catch(speicherFehler);
  return ketten[schluessel];
}
function speicherFehler(e) {
  var code = e && e.code;
  if (code === 'invalid_argument') { S.schreiben = false; melde('Du kannst hier nur lesen. Zum Mitplanen braucht es Zugriff als Mitwirkende.'); render(); }
  else if (code === 'quota_exceeded') melde('Der gemeinsame Speicher ist voll. Alte Reisen löschen.');
  else if (code === 'resource_exhausted') melde('Zu viele Änderungen auf einmal. Kurz warten und noch einmal.');
  else melde('Nicht gespeichert. Bitte noch einmal versuchen.');
}
function setze(pfad, id, daten) {
  if (!S.schreiben) return Promise.resolve();
  if (S.art === 'supabase') return sbAendern(pfad, id, 'setzen', daten);
  if (S.art === 'lokal') { var d = lokalLies(pfad); d[id] = kopie(daten); lokalSchreib(pfad, d); return Promise.resolve(); }
  return inReihe(pfad + '/' + id, function () { return S.db.collection(pfad).doc(id).set(kopie(daten)); });
}
function aendere(pfad, id, patch) {
  if (!S.schreiben) return Promise.resolve();
  if (S.art === 'supabase') return sbAendern(pfad, id, 'aendern', patch);
  if (S.art === 'lokal') { var d = lokalLies(pfad); d[id] = mische(d[id] || {}, patch); lokalSchreib(pfad, d); return Promise.resolve(); }
  return inReihe(pfad + '/' + id, function () { return S.db.collection(pfad).doc(id).update(kopie(patch)); });
}
function weg(pfad, id) {
  if (!S.schreiben) return Promise.resolve();
  if (S.art === 'supabase') return sbAendern(pfad, id, 'loeschen', null);
  if (S.art === 'lokal') { var d = lokalLies(pfad); delete d[id]; lokalSchreib(pfad, d); return Promise.resolve(); }
  return inReihe(pfad + '/' + id, function () { return S.db.collection(pfad).doc(id).delete(); });
}

/* ---------- gemeinsame Daten ---------- */
var STIMMEN = {}, EINFAELLE = {}, REISEN = {}, LISTEN = null, PROFIL_EIGEN = null;
inhalteAnwenden(D.inhalte);
function name(pid) { return pid === S.ich ? 'du' : (S.namen[pid] || 'jemand'); }

/* Module tragen sich hier ein: Ansichten, Klicks, Änderungen, Formulare. */
var ANSICHT = {}, KLICK = [], AENDERUNG = [], SENDEN = [];

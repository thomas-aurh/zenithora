// Prüft die Daten von Zenithora. Rot heißt: Daten ausbessern, nicht die Prüfung.
// Öffentliche Daten aus src/daten/, Inhalte (Profil, Ideen, Vorlagen, Klima) aus einem Ordner:
//   node test/pruefe_daten.js              mit den Beispielinhalten aus test/beispiel/
//   node test/pruefe_daten.js <ordner>     mit echten Inhalten (vor dem Einspeisen)
'use strict';
const fs = require('fs');
const path = require('path');
const lies = (p) => JSON.parse(fs.readFileSync(path.isAbsolute(p) ? p : path.join(__dirname, '..', p), 'utf8'));
const ordner = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'beispiel');
const profil = lies(path.join(ordner, 'profil.json'));
const ferien = lies('src/daten/ferien.json');
const ideen = lies(path.join(ordner, 'ideen.json'));
const vorlagen = lies(path.join(ordner, 'vorlagen.json'));
const klimaPfad = path.join(ordner, 'klima.json');
const eigenPfad = path.join(ordner, 'ferien_eigen.json');
if (fs.existsSync(eigenPfad)) {
  const eigen = lies(eigenPfad);
  for (const t of ferien.ferien) Object.assign(t, eigen[t.id] || {});
  for (const id of Object.keys(eigen)) if (!ferien.ferien.some((t) => t.id === id)) console.warn('ferien_eigen: ' + id + ' ist kein Ferientermin (mehr)');
}
const karte = lies('src/daten/karte.json');
const fehler = [];
const f = (wo, was) => fehler.push(wo + ': ' + was);

const ARTEN = ['stadt', 'berg', 'see', 'natur', 'erlebnis', 'familie', 'wellness'];
const ZEITEN = ['pfingsten', 'sommer', 'allerheiligen', 'weihnachten', 'fasching', 'ostern', 'wochenende'];
const ANREISE = ['auto', 'bahn', 'flug', 'bus'];
const iso = /^\d{4}-\d{2}-\d{2}$/;

// Ferien
let vorher = '';
for (const t of ferien.ferien) {
  if (!iso.test(t.von) || !iso.test(t.bis)) f(t.id, 'Datum nicht JJJJ-MM-TT');
  if (t.bis < t.von) f(t.id, 'endet vor dem Beginn');
  if (t.von < vorher) f(t.id, 'nicht nach Datum sortiert');
  if (t.zeit && !ZEITEN.includes(t.zeit)) f(t.id, 'unbekannte zeit ' + t.zeit);
  if (t.reise_ab && (t.reise_ab < t.von || t.reise_ab > t.bis)) f(t.id, 'reise_ab liegt nicht in den Ferien');
  vorher = t.von;
}

// Orte, die nicht wieder vorgeschlagen werden
const gesperrt = profil.besucht.flatMap((b) => b.orte).concat(profil.sperrwoerter || []);
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const ids = new Set();

for (const i of ideen) {
  const wo = i.id || '(ohne id)';
  if (!/^[a-z0-9-]+$/.test(i.id || '')) f(wo, 'id klein, ohne Umlaute, mit Bindestrich');
  if (ids.has(i.id)) f(wo, 'id doppelt');
  ids.add(i.id);
  for (const k of ['titel', 'land', 'region', 'dauer', 'passt_weil', 'hinweise']) if (!i[k] || typeof i[k] !== 'string') f(wo, k + ' fehlt');
  if (!Array.isArray(i.arten) || !i.arten.length || i.arten.some((a) => !ARTEN.includes(a))) f(wo, 'arten leer oder unbekannt');
  if (!Array.isArray(i.zeiten) || !i.zeiten.length || i.zeiten.some((a) => !ZEITEN.includes(a))) f(wo, 'zeiten leer oder unbekannt');
  if (!Array.isArray(i.anreise) || !i.anreise.length || i.anreise.some((a) => !ANREISE.includes(a))) f(wo, 'anreise leer oder unbekannt');
  if (![1, 2, 3].includes(i.trubel)) f(wo, 'trubel 1–3');
  if (![1, 2, 3].includes(i.kosten)) f(wo, 'kosten 1–3');
  if (!Array.isArray(i.highlights) || i.highlights.length < 3 || i.highlights.length > 6) f(wo, '3–6 highlights');
  if (i.anreise.includes('auto')) {
    if (typeof i.fahrzeit_h !== 'number') f(wo, 'fahrzeit_h fehlt bei Anreise Auto');
    else if (i.fahrzeit_h > profil.max_fahrzeit_h && !i.zwischenstopp) f(wo, 'über ' + profil.max_fahrzeit_h + ' h Fahrt ohne zwischenstopp');
  }
  if (i.zeiten.includes('sommer') && !(i.stationen && i.stationen.length === 2)) f(wo, 'Sommer-Ideen haben genau 2 Stationen');
  if (i.trubel === 3 && !/voll|andrang|überlaufen|betrieb/i.test(i.hinweise || '')) f(wo, 'trubel 3 ohne Hinweis zum Andrang');
  if (!Array.isArray(i.koord) || i.koord.length !== 2 || Math.abs(i.koord[0]) > 90 || Math.abs(i.koord[1]) > 180) f(wo, 'koord [Breite, Länge] fehlt');
  const q = i.quellen || [];
  if (q.length < 2) f(wo, 'mindestens 2 Quellen');
  for (const x of q) if (!x.titel || !/^https:\/\/[^\s]+$/.test(x.url || '')) f(wo, 'Quelle ohne Titel oder https-URL');
  const text = norm([i.titel, i.region, (i.stationen || []).map((s) => s.ort).join(' '), i.zwischenstopp || ''].join(' '));
  for (const g of gesperrt) if (new RegExp('\\b' + norm(g).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(text)) f(wo, 'enthält schon besuchten oder gesperrten Ort „' + g + '“');
}

// Vorlagen für neue Reisen
const WENN = ['land', 'nicht_land', 'anreise', 'arten', 'zeiten'];
const pruefeWenn = (wo, w) => {
  if (w == null) return;
  for (const k of Object.keys(w)) if (!WENN.includes(k) || !Array.isArray(w[k]) || !w[k].length) f(wo, 'wenn.' + k + ' unbekannt oder leer');
  for (const a of w.anreise || []) if (!ANREISE.includes(a)) f(wo, 'wenn.anreise ' + a);
  for (const a of w.arten || []) if (!ARTEN.includes(a)) f(wo, 'wenn.arten ' + a);
  for (const a of w.zeiten || []) if (!ZEITEN.includes(a)) f(wo, 'wenn.zeiten ' + a);
};
vorlagen.todos.forEach((t, n) => {
  const wo = 'To-do-Vorlage ' + (n + 1);
  if (!t.text) f(wo, 'text fehlt');
  if (!Number.isInteger(t.tage) || t.tage < 0) f(wo, 'tage ganze Zahl ab 0');
  if (t.tage_sommer != null && (!Number.isInteger(t.tage_sommer) || t.tage_sommer < t.tage)) f(wo, 'tage_sommer ganze Zahl, nicht kleiner als tage');
  pruefeWenn(wo, t.wenn);
});
vorlagen.packen.forEach((t, n) => { const wo = 'Pack-Vorlage ' + (n + 1); if (!t.text || !t.kat) f(wo, 'text und kat nötig'); pruefeWenn(wo, t.wenn); });
if (!Array.isArray(vorlagen.buchungsarten) || !vorlagen.buchungsarten.length) f('vorlagen', 'buchungsarten fehlen');
if (!Array.isArray(profil.personen) || !profil.personen.length) f('profil', 'personen fehlen');
for (const o of profil.besucht.flatMap((b) => b.orte)) if (!profil.orte_koord || !profil.orte_koord[o]) f('profil', 'Koordinate für besuchten Ort ' + o + ' fehlt');

// Kartendaten (werkzeuge/karte-bauen.js)
if (!Array.isArray(karte.box) || karte.box.length !== 4) f('karte', 'box fehlt');
for (const k of ['land', 'grenzen', 'seen']) if (!Array.isArray(karte[k]) || !karte[k].length) f('karte', k + ' leer');
if (!karte.quelle || !/OpenStreetMap/.test(karte.quelle)) f('karte', 'Quellenangabe mit OpenStreetMap fehlt');
const relief = lies('src/daten/relief.json');
if (!/^data:image\/webp;base64,/.test(relief.bild || '') || relief.bild.length > 1500000) f('relief', 'Bild fehlt oder zu groß');
if (!Array.isArray(relief.grenzen) || relief.grenzen.length !== 2 || !/Terrain Tiles/.test(relief.quelle || '')) f('relief', 'Grenzen oder Quelle fehlen');
const strassen = lies('src/daten/strassen.json');
if (!Array.isArray(strassen.linien) || strassen.linien.filter((l) => l[0] === 1).length < 50) f('strassen', 'Autobahnen fehlen');
if (strassen.linien.some((l) => ![1, 2, 3].includes(l[0]) || l.length < 6 || l.length % 2)) f('strassen', 'Linie im falschen Format');
if (!/Natural Earth|OpenStreetMap/.test(strassen.quelle || '')) f('strassen', 'Quelle fehlt');
if (!Array.isArray(karte.flusslinien) || karte.flusslinien.length < 50) f('karte', 'Flusslinien fehlen');
for (const i of ideen) if (i.koord && !(i.koord[1] >= karte.box[0] - 25 && i.koord[0] >= karte.box[1] - 15)) f(i.id, 'koord weit außerhalb');

// Klima je Monat (optional, werkzeuge/klima-bauen.js)
if (fs.existsSync(klimaPfad)) {
  const klima = lies(klimaPfad);
  if (!/Open-Meteo/.test(klima.quelle || '') || !Array.isArray(klima.zeitraum)) f('klima', 'Quelle oder Zeitraum fehlt');
  const ideeKoord = Object.fromEntries(ideen.map((i) => [i.id, i.koord]));
  for (const [id, o] of Object.entries(klima.orte || {})) {
    if (!ideeKoord[id]) f('klima', id + ' ist keine Idee mehr');
    else if (JSON.stringify(o.koord) !== JSON.stringify(ideeKoord[id])) f('klima', id + ': Koordinate der Idee geändert, werkzeuge/klima-bauen.js --alle');
    if (!Array.isArray(o.monate) || o.monate.length !== 12 || o.monate.some((m) => m && (m.length !== 3 || m[0] < m[1] || m[2] < 0 || m[2] > 31))) f('klima', id + ': Monatswerte im falschen Format');
  }
}

// Große Bahnhöfe und Flughäfen (werkzeuge/verkehr-bauen.js)
if (fs.existsSync(path.join(__dirname, '..', 'src/daten/verkehr.json'))) {
  const v = lies('src/daten/verkehr.json');
  if (!/Trainline/.test(v.quelle || '') || !/OurAirports/.test(v.quelle || '')) f('verkehr', 'Quellen fehlen');
  const drin = (la, lo) => lo >= karte.box[0] && lo <= karte.box[2] && la >= karte.box[1] && la <= karte.box[3];
  if (!Array.isArray(v.bahnhoefe) || v.bahnhoefe.length < 30) f('verkehr', 'zu wenige Bahnhöfe');
  for (const b of v.bahnhoefe || []) if (typeof b[0] !== 'string' || !drin(b[1], b[2])) f('verkehr', 'Bahnhof ' + b[0] + ' ohne Namen oder außerhalb');
  if (!Array.isArray(v.flughaefen) || !v.flughaefen.some((x) => x[0] === 'MUC') || !v.flughaefen.some((x) => x[0] === 'FMM')) f('verkehr', 'München oder Memmingen fehlt');
  for (const x of v.flughaefen || []) if (!/^[A-Z]{3}$/.test(x[0]) || !drin(x[2], x[3])) f('verkehr', 'Flughafen ' + x[0] + ' ohne IATA-Code oder außerhalb');
}

// Bahnstrecken (werkzeuge/bahn-bauen.js)
if (fs.existsSync(path.join(__dirname, '..', 'src/daten/bahn.json'))) {
  const bahn = lies('src/daten/bahn.json');
  if (!/Natural Earth/.test(bahn.quelle || '') || !Array.isArray(bahn.linien) || bahn.linien.filter((l) => l[0] === 1).length < 50) f('bahn', 'Quelle oder Hauptstrecken fehlen');
  if (bahn.linien.some((l) => ![1, 2, 3].includes(l[0]) || l.length < 6 || l.length % 2)) f('bahn', 'Linie im falschen Format');
}

if (fehler.length) { console.error('Zenithora: Daten fehlerhaft\n- ' + fehler.join('\n- ')); process.exit(1); }
console.log('Daten in Ordnung:', ideen.length, 'Ideen,', ferien.ferien.length, 'Ferientermine');

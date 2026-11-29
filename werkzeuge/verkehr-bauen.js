// Baut src/daten/verkehr.json: große Bahnhöfe und Flughäfen im Kartenausschnitt (box aus karte.json).
// Bahnhöfe: feste Auswahl der Fernverkehrsknoten unten (BAHNHOEFE), Koordinaten aus der Bahnhofsliste von Trainline
//   (github.com/trainline-eu/stations, stations.csv, ODbL; Quellen u. a. OpenStreetMap, SBB, SNCF).
// Flughäfen: alle „large_airport“ mit Linienverkehr und IATA-Code aus OurAirports (ourairports.com, gemeinfrei).
// Aufruf (beide Dateien vorher laden, z. B. in einen leeren Ordner):
//   curl -o <ordner>/stations.csv https://raw.githubusercontent.com/trainline-eu/stations/master/stations.csv
//   curl -o <ordner>/airports.csv https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv
//   node werkzeuge/verkehr-bauen.js <ordner>
'use strict';
const fs = require('fs');
const path = require('path');
const ordner = process.argv[2];
if (!ordner) { console.error('Aufruf: node verkehr-bauen.js <Ordner mit stations.csv und airports.csv>'); process.exit(1); }
const BOX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'daten', 'karte.json'), 'utf8')).box;

// Name in stations.csv → Name auf der Karte (deutsch, wo es einen gebräuchlichen gibt)
const BAHNHOEFE = {
  'München Hbf': 'München Hbf', 'Augsburg Hbf': 'Augsburg Hbf', 'Nürnberg Hbf': 'Nürnberg Hbf', 'Würzburg Hbf': 'Würzburg Hbf',
  'Regensburg Hbf': 'Regensburg Hbf', 'Passau Hbf': 'Passau Hbf', 'Rosenheim': 'Rosenheim', 'Kempten (Allgäu) Hbf': 'Kempten Hbf',
  'Garmisch-Partenkirchen': 'Garmisch-Partenkirchen', 'Lindau-Reutin': 'Lindau-Reutin', 'Ulm Hbf': 'Ulm Hbf',
  'Stuttgart Hbf': 'Stuttgart Hbf', 'Karlsruhe Hbf': 'Karlsruhe Hbf', 'Mannheim Hbf': 'Mannheim Hbf',
  'Frankfurt (Main) Hbf': 'Frankfurt (Main) Hbf', 'Freiburg (Breisgau) Hbf': 'Freiburg Hbf', 'Saarbrücken Hbf': 'Saarbrücken Hbf',
  'Köln Hbf': 'Köln Hbf', 'Erfurt Hbf': 'Erfurt Hbf', 'Leipzig Hbf': 'Leipzig Hbf', 'Dresden Hbf': 'Dresden Hbf',
  'Salzburg Hbf': 'Salzburg Hbf', 'Innsbruck Hbf': 'Innsbruck Hbf', 'Wörgl': 'Wörgl', 'Kufstein': 'Kufstein',
  'Linz/Donau Hbf': 'Linz Hbf', 'St. Pölten Hbf': 'St. Pölten Hbf', 'Wien Hbf': 'Wien Hbf', 'Graz Hbf': 'Graz Hbf',
  'Villach Hbf': 'Villach Hbf', 'Klagenfurt Hbf': 'Klagenfurt Hbf', 'Bregenz': 'Bregenz', 'Feldkirch': 'Feldkirch',
  'Zürich HB': 'Zürich HB', 'Basel SBB': 'Basel SBB', 'Bern': 'Bern', 'Luzern': 'Luzern', 'Chur': 'Chur', 'Buchs SG': 'Buchs SG',
  'Brig': 'Brig', 'Lausanne': 'Lausanne', 'Genève': 'Genf', 'Milano Centrale': 'Mailand Centrale',
  'Verona Porta Nuova': 'Verona Porta Nuova', 'Venezia Santa Lucia': 'Venedig Santa Lucia', 'Padova': 'Padua',
  'Bolzano/Bozen': 'Bozen', 'Trento': 'Trient', 'Brescia': 'Brescia', 'Udine': 'Udine', 'Trieste Centrale': 'Triest Centrale',
  'Torino Porta Nuova': 'Turin Porta Nuova', 'Genova Piazza Principe': 'Genua Piazza Principe', 'Bologna Centrale': 'Bologna Centrale',
  'Firenze Santa Maria Novella': 'Florenz S. M. Novella', 'Domodossola': 'Domodossola',
  'Strasbourg': 'Straßburg', 'Mulhouse': 'Mülhausen', 'Dijon': 'Dijon', 'Lyon Part-Dieu': 'Lyon Part-Dieu',
  'Marseille St-Charles': 'Marseille St-Charles', 'Nice Ville': 'Nizza', 'Luxembourg': 'Luxemburg',
  'Praha hl.n.': 'Prag hl. n.', 'Plzeň hl.n.': 'Pilsen hl. n.', 'České Budějovice': 'Budweis', 'Brno hl.n.': 'Brünn hl. n.',
  'Bratislava hl.st.': 'Bratislava hl. st.', 'Ljubljana': 'Ljubljana', 'Zagreb Glavni kolodvor': 'Zagreb Glavni kolodvor',
  // erweiterter Ausschnitt (rund 200 km mehr nach allen Seiten)
  'Paris Gare de Lyon': 'Paris Gare de Lyon', 'Paris Gare de l’Est': 'Paris Gare de l’Est', 'Paris Gare du Nord': 'Paris Gare du Nord',
  'Lille Europe Eurostar': 'Lille Europe', 'Reims': 'Reims', 'Metz': 'Metz', 'Grenoble': 'Grenoble', 'Montpellier St-Roch': 'Montpellier',
  'Bruxelles-Midi': 'Brüssel-Süd', 'Amsterdam-Centraal': 'Amsterdam Centraal', 'Düsseldorf Hbf': 'Düsseldorf Hbf', 'Dortmund Hbf': 'Dortmund Hbf',
  'Kassel-Wilhelmshöhe': 'Kassel-Wilhelmshöhe', 'Fulda': 'Fulda', 'Hannover Hbf': 'Hannover Hbf', 'Magdeburg Hbf': 'Magdeburg Hbf',
  'Halle (Saale) Hbf': 'Halle (Saale) Hbf', 'Berlin Hbf': 'Berlin Hbf', 'Wrocław Główny': 'Breslau Główny', 'Kraków Główny': 'Krakau Główny',
  'Warszawa-Centralna': 'Warschau Centralna', 'Győr': 'Győr', 'Budapest-Keleti': 'Budapest-Keleti', 'Rijeka': 'Rijeka', 'Split': 'Split',
  'Sarajevo': 'Sarajevo', 'Pisa Centrale': 'Pisa Centrale', 'Rimini': 'Rimini', 'Ancona': 'Ancona', 'Pescara Centrale': 'Pescara Centrale',
  'Roma Termini': 'Rom Termini', 'Bari Centrale': 'Bari Centrale'
};
// IATA → Name auf der Karte (Stadt); fehlt einer, steht der Ort aus OurAirports da
const FLUG_NAMEN = {
  CDG: 'Paris-Charles de Gaulle', ORY: 'Paris-Orly', BER: 'Berlin', HAJ: 'Hannover', AMS: 'Amsterdam', BUD: 'Budapest', FCO: 'Rom-Fiumicino', CIA: 'Rom-Ciampino',
  WAW: 'Warschau', KRK: 'Krakau', BEG: 'Belgrad', BRI: 'Bari', NAP: 'Neapel', PSR: 'Pescara', AOI: 'Ancona',
  OTP: 'Bukarest-Otopeni', BBU: 'Bukarest-Băneasa', MAN: 'Manchester', GHV: 'Brașov', BIO: 'Bilbao', BQT: 'Brest',
  LHR: 'London-Heathrow', LGW: 'London-Gatwick', STN: 'London-Stansted', LTN: 'London-Luton', BHX: 'Birmingham', EMA: 'East Midlands',
  LBA: 'Leeds/Bradford', HAM: 'Hamburg', SZZ: 'Stettin', RZE: 'Rzeszów', SKP: 'Skopje', OLB: 'Olbia', NTE: 'Nantes', BOD: 'Bordeaux',
  BVA: 'Paris-Beauvais', FMO: 'Münster/Osnabrück', LIL: 'Lille', NRN: 'Weeze (Niederrhein)', PAD: 'Paderborn/Lippstadt', TIA: 'Tirana',
  TLS: 'Toulouse', TZL: 'Tuzla', WMI: 'Warschau-Modlin', KTW: 'Kattowitz', POZ: 'Posen', OST: 'Ostende', RTM: 'Rotterdam',
  MUC: 'München', NUE: 'Nürnberg', FMM: 'Memmingen', STR: 'Stuttgart', FDH: 'Friedrichshafen', FRA: 'Frankfurt', HHN: 'Frankfurt-Hahn',
  FKB: 'Karlsruhe/Baden-Baden', CGN: 'Köln/Bonn', DUS: 'Düsseldorf', DTM: 'Dortmund', ERF: 'Erfurt', LEJ: 'Leipzig/Halle', DRS: 'Dresden',
  KSF: 'Kassel', SZG: 'Salzburg', INN: 'Innsbruck', LNZ: 'Linz', VIE: 'Wien', GRZ: 'Graz', KLU: 'Klagenfurt', ZRH: 'Zürich', GVA: 'Genf',
  BSL: 'Basel/Mülhausen', MXP: 'Mailand Malpensa', LIN: 'Mailand Linate', BGY: 'Bergamo', VRN: 'Verona', VCE: 'Venedig', TSF: 'Treviso',
  TRS: 'Triest', BLQ: 'Bologna', TRN: 'Turin', GOA: 'Genua', PSA: 'Pisa', FLR: 'Florenz', RMI: 'Rimini', PEG: 'Perugia',
  LJU: 'Ljubljana', ZAG: 'Zagreb', PUY: 'Pula', RJK: 'Rijeka', ZAD: 'Zadar', SPU: 'Split', PRG: 'Prag', BTS: 'Bratislava',
  JCL: 'Budweis', KLV: 'Karlsbad', PED: 'Pardubice', OSR: 'Ostrau', LYS: 'Lyon', MRS: 'Marseille', NCE: 'Nizza', MPL: 'Montpellier',
  SXB: 'Straßburg', LUX: 'Luxemburg', BRU: 'Brüssel', CRL: 'Brüssel-Charleroi', MST: 'Maastricht', EIN: 'Eindhoven', WRO: 'Breslau',
  PEV: 'Pécs', BNX: 'Banja Luka', SJJ: 'Sarajevo', OMO: 'Mostar'
};

function csv(text, trenner) {
  // einfache CSV mit Anführungszeichen; erste Zeile sind die Spalten
  const zeilen = [], z = [];
  let w = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) { if (c === '"') { if (text[i + 1] === '"') { w += '"'; i++; } else inQ = false; } else w += c; continue; }
    if (c === '"') inQ = true;
    else if (c === trenner) { z.push(w); w = ''; }
    else if (c === '\n') { z.push(w.replace(/\r$/, '')); zeilen.push(z.splice(0)); w = ''; }
    else w += c;
  }
  if (w || z.length) { z.push(w); zeilen.push(z.splice(0)); }
  const kopf = zeilen.shift();
  return zeilen.map((r) => Object.fromEntries(kopf.map((k, n) => [k, r[n]])));
}
const imRahmen = (lat, lon) => lon >= BOX[0] && lon <= BOX[2] && lat >= BOX[1] && lat <= BOX[3];
const r5 = (x) => Math.round(Number(x) * 1e4) / 1e4;

const stationen = csv(fs.readFileSync(path.join(ordner, 'stations.csv'), 'utf8'), ';');
const bahnhoefe = [], fehlt = [];
for (const [quelle, name] of Object.entries(BAHNHOEFE)) {
  const s = stationen.filter((x) => x.name === quelle && x.latitude && imRahmen(Number(x.latitude), Number(x.longitude)));
  if (!s.length) { fehlt.push(quelle); continue; }
  const x = s.find((y) => y.is_main_station === 't') || s[0];
  bahnhoefe.push([name, r5(x.latitude), r5(x.longitude), x.country]);
}
if (fehlt.length) { console.error('Nicht in stations.csv gefunden: ' + fehlt.join(', ')); process.exit(1); }

const flug = csv(fs.readFileSync(path.join(ordner, 'airports.csv'), 'utf8'), ',')
  .filter((a) => a.type === 'large_airport' && a.scheduled_service === 'yes' && a.iata_code && imRahmen(Number(a.latitude_deg), Number(a.longitude_deg)))
  .map((a) => [a.iata_code, FLUG_NAMEN[a.iata_code] || a.municipality || a.name, r5(a.latitude_deg), r5(a.longitude_deg), a.iso_country])
  .sort((a, b) => a[0].localeCompare(b[0]));

const ziel = path.join(__dirname, '..', 'src', 'daten', 'verkehr.json');
fs.writeFileSync(ziel, JSON.stringify({
  quelle: 'Bahnhöfe: Trainline stations.csv (ODbL, u. a. © OpenStreetMap-Mitwirkende); Flughäfen: OurAirports (gemeinfrei)',
  stand: new Date().toISOString().slice(0, 10),
  bahnhoefe: bahnhoefe.sort((a, b) => a[0].localeCompare(b[0], 'de')),
  flughaefen: flug
}) + '\n');
console.log('geschrieben:', ziel, bahnhoefe.length, 'Bahnhöfe,', flug.length, 'Flughäfen');

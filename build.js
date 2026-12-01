// Baut Zenithora zu einer Datei: Seite + Stil + Daten + Code → dist/Zenithora.html
// Das Repo ist öffentlich und enthält keine Inhalte der Familie (Ideen, Profil, Vorlagen, Klima je Idee). Die lädt die
// App nach der Anmeldung aus Supabase. Für Tests und den Blick am eigenen Rechner lassen sich Inhalte einbetten:
//   node build.js                      ohne Inhalte (so wird veröffentlicht)
//   node build.js --beispiel           mit den neutralen Beispielinhalten aus test/beispiel/
//   node build.js --inhalte <ordner>   mit Inhalten aus einem Ordner (profil, ideen, vorlagen, klima, ferien_eigen .json)
'use strict';
const fs = require('fs');
const path = require('path');
const hier = __dirname;
const lies = (p) => fs.readFileSync(path.isAbsolute(p) ? p : path.join(hier, p), 'utf8');
const json = (p) => JSON.parse(lies(p));
const gibt = (p) => fs.existsSync(path.isAbsolute(p) ? p : path.join(hier, p));

const arg = process.argv.slice(2);
const ordner = arg.includes('--beispiel') ? path.join(hier, 'test/beispiel') : arg.includes('--inhalte') ? path.resolve(arg[arg.indexOf('--inhalte') + 1]) : null;
function inhalteAus(o) {
  if (!o) return null;
  const teil = (n) => (gibt(path.join(o, n + '.json')) ? json(path.join(o, n + '.json')) : null);
  return { profil: teil('profil'), ideen: teil('ideen') || [], vorlagen: teil('vorlagen'), klima: teil('klima'), ferien_eigen: teil('ferien_eigen') };
}

const daten = {
  ferien: json('src/daten/ferien.json'),
  orientierung: json('src/daten/orientierung.json'),
  // mit eingebetteten Inhalten (Tests, lokaler Blick) ohne Supabase: dann gilt der Browser-Speicher
  dienst: !ordner && gibt('src/daten/dienst.json') ? json('src/daten/dienst.json') : null,
  karte: json('src/daten/karte.json'),
  relief: json('src/daten/relief.json'),
  strassen: json('src/daten/strassen.json'),
  bahn: gibt('src/daten/bahn.json') ? json('src/daten/bahn.json') : null,
  verkehr: gibt('src/daten/verkehr.json') ? json('src/daten/verkehr.json') : null,
  notfall: json('src/daten/notfall.json'),
  inhalte: inhalteAus(ordner),
};
// Code: alle Module aus src/js in Namensreihenfolge, zusammen in einer Funktion
const dateien = fs.readdirSync(path.join(hier, 'src/js')).filter((f) => f.endsWith('.js')).sort();
const code = "(function () {\n'use strict';\n" + dateien.map((f) => '/* ' + f + ' */\n' + lies('src/js/' + f)).join('\n') + '\n})();\n';
const datenText = JSON.stringify(daten).replace(/</g, '\\u003c');
const vendorJs = ['leaflet.js'].concat(gibt('src/vendor/supabase.js') ? ['supabase.js'] : []).map((f) => lies('src/vendor/' + f)).join('\n;\n');
const inhalt = lies('src/seite.html')
  .replace('/*STIL*/', () => lies('src/vendor/leaflet.css') + '\n' + lies('src/stil.css'))
  .replace('/*LEAFLET*/', () => vendorJs.replace(/<\/script/gi, '<\\/script'))
  .replace('/*DATEN*/', () => datenText)
  .replace('/*APP*/', () => code.replace(/<\/script/gi, '<\\/script'));

// Favicon: das Logo Sternkuppel als SVG
const favicon = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="10" fill="#0e3b4b"/>' +
  '<path d="M5 38a19 19 0 0 1 38 0" fill="none" stroke="#8fd0de" stroke-width="3" stroke-linecap="round"/><path d="M8 38l7.5-7 4.5 3.5 5-5 5.5 4.5 3-2 7.5 6z" fill="#7fbf98"/>' +
  '<path d="M24 9Q25.4 17.6 31.5 19 25.4 20.4 24 27.5 22.6 20.4 16.5 19 22.6 17.6 24 9z" fill="#f2c75e"/></svg>');
const kopf = gibt('src/kopf.html') ? lies('src/kopf.html') : '';
const huelle = '<!doctype html><html lang="de"><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  '<link rel="icon" href="' + favicon + '">' + kopf +
  '<style>:root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}' +
  'body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style></head><body>\n';

fs.mkdirSync(path.join(hier, 'dist'), { recursive: true });
fs.writeFileSync(path.join(hier, 'dist/check.js'), code);
fs.writeFileSync(path.join(hier, 'dist/Zenithora.html'), huelle + inhalt + '</body></html>');
console.log('dist/Zenithora.html', Buffer.byteLength(inhalt), 'Bytes,', daten.inhalte ? daten.inhalte.ideen.length + ' Ideen eingebettet' : 'ohne Inhalte');

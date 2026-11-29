// Datenschutzprüfung: Das Repo ist öffentlich, private Angaben der Familie gehören nicht hinein. Die Liste der
// verbotenen Wörter steht deshalb nie im Repo: im Workflow aus dem Geheimnis ZT_SPERRLISTE (durch Komma oder
// Zeilenumbruch getrennt), am eigenen Rechner aus der Datei .sperrliste (in .gitignore). Gesucht wird als ganzes Wort,
// ohne Groß/Klein, in allen versionierten Dateien und im gebauten dist/.
// Aufruf: node werkzeuge/datenschutz.js [weitere Dateien …]
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const wurzel = path.join(__dirname, '..');

function liste() {
  let roh = process.env.ZT_SPERRLISTE || '';
  const datei = path.join(wurzel, '.sperrliste');
  if (fs.existsSync(datei)) roh += '\n' + fs.readFileSync(datei, 'utf8');
  return [...new Set(roh.split(/[,\n]/).map((w) => w.trim()).filter((w) => w && !w.startsWith('#')))];
}
function dateien(extra) {
  let l = [];
  try { l = execSync('git ls-files -co --exclude-standard', { cwd: wurzel, encoding: 'utf8' }).split('\n').filter(Boolean); } catch (e) { l = []; }
  const dist = path.join(wurzel, 'dist');
  if (fs.existsSync(dist)) fs.readdirSync(dist).forEach((f) => l.push('dist/' + f));
  return l.concat(extra).filter((f) => f !== '.sperrliste');
}
function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

const woerter = liste();
if (!woerter.length) { console.log('Datenschutz: keine Sperrliste (ZT_SPERRLISTE oder .sperrliste), Prüfung übersprungen'); process.exit(0); }
const re = new RegExp('(^|[^\\p{L}\\p{N}])(' + woerter.map(escRe).join('|') + ')(?=$|[^\\p{L}\\p{N}])', 'iu');
let treffer = 0;
dateien(process.argv.slice(2)).forEach((f) => {
  const voll = path.isAbsolute(f) ? f : path.join(wurzel, f);
  if (!fs.existsSync(voll) || fs.statSync(voll).isDirectory()) return;
  const text = fs.readFileSync(voll, 'utf8');
  if (!re.test(text)) return;
  text.split('\n').forEach((z, n) => {
    if (re.test(z)) { treffer++; console.log(f + ':' + (n + 1) + ': ' + z.trim().slice(0, 160)); }
  });
});
if (treffer) { console.log('Datenschutz: ' + treffer + ' Treffer, bitte neutral umschreiben'); process.exit(1); }
console.log('Datenschutz: ' + woerter.length + ' Wörter geprüft, keine Treffer');

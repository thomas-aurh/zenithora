// Erzeugt die App-Symbole (PNG) aus dem Logo Sternkuppel mit Chromium (Playwright).
// Aufruf: node werkzeuge/symbole-bauen.js   (eigener Chrome über ZT_CHROME). Ergebnis: src/web/symbole/*.png
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('playwright-core'); } })();
const ziel = path.join(__dirname, '..', 'src/web/symbole');
const logo = (rand) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" ' + (rand ? '' : 'rx="10" ') + 'fill="#0e3b4b"/>' +
  '<g transform="' + (rand ? 'translate(7.2 7.2) scale(.7)' : '') + '"><path d="M5 38a19 19 0 0 1 38 0" fill="none" stroke="#8fd0de" stroke-width="3" stroke-linecap="round"/>' +
  '<path d="M8 38l7.5-7 4.5 3.5 5-5 5.5 4.5 3-2 7.5 6z" fill="#7fbf98"/>' +
  '<path d="M24 9Q25.4 17.6 31.5 19 25.4 20.4 24 27.5 22.6 20.4 16.5 19 22.6 17.6 24 9z" fill="#f2c75e"/></g></svg>';
(async () => {
  fs.mkdirSync(ziel, { recursive: true });
  const b = await chromium.launch(process.env.ZT_CHROME ? { executablePath: process.env.ZT_CHROME } : {});
  const p = await b.newPage();
  const bild = async (datei, groesse, svg) => {
    await p.setViewportSize({ width: groesse, height: groesse });
    await p.setContent('<html><body style="margin:0;background:transparent">' + svg.replace('<svg ', '<svg width="' + groesse + '" height="' + groesse + '" ') + '</body></html>');
    fs.mkdirSync(path.dirname(datei), { recursive: true });
    await p.screenshot({ path: datei, omitBackground: true });
    console.log(path.relative(path.join(__dirname, '..'), datei));
  };
  for (const [name, groesse, rand] of [['symbol-192', 192, false], ['symbol-512', 512, false], ['symbol-maskierbar-512', 512, true]]) await bild(path.join(ziel, name + '.png'), groesse, logo(rand));
  // Android: klassisches Symbol (rund und eckig) je Dichte, dazu der Vordergrund des adaptiven Symbols (108 dp, Logo im
  // mittleren Bereich, Hintergrundfarbe in values/ic_launcher_background.xml)
  const res = path.join(__dirname, '..', 'android/app/src/main/res');
  if (fs.existsSync(res)) {
    const vorne = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><g transform="translate(9.1 9.1) scale(.62)">' + logo(true).replace(/^.*?<g transform="[^"]*">/, '').replace(/<\/svg>$/, '') + '</svg>';
    for (const [d, f] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
      await bild(path.join(res, 'mipmap-' + d, 'ic_launcher.png'), 48 * f, logo(false));
      await bild(path.join(res, 'mipmap-' + d, 'ic_launcher_round.png'), 48 * f, logo(false).replace('rx="10"', 'rx="24"'));
      await bild(path.join(res, 'mipmap-' + d, 'ic_launcher_foreground.png'), 108 * f, vorne);
    }
  }
  await b.close();
})();

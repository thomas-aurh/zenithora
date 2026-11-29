// Baut src/daten/relief.json: Schummerung (Hangschatten) des Kartenausschnitts als Graubild (WebP, data-URL).
// Quelle: Terrain Tiles auf AWS Open Data (Mapzen, Kodierung "terrarium"; Daten u. a. SRTM, GMTED, EU-DEM).
// Kachel-Zoom 8 im Web-Mercator, also passend zu Leaflet: das Bild wird mit L.imageOverlay auf die Kachelgrenzen gelegt.
// Grau 128 = flach; heller = Sonnenhang (Licht von Nordwest) und Hochgebirge, dunkler = Schattenhang.
// Die Karte legt es mit mix-blend-mode: soft-light über die Landfarbe, das wirkt hell und dunkel.
// Einmalig von Hand (braucht Netz und Playwright):  node werkzeuge/relief-bauen.js <leerer Arbeitsordner>
'use strict';
const fs = require('fs');
const path = require('path');
const https = require('https');
const { chromium } = require('playwright');
const arbeit = process.argv[2];
if (!arbeit) { console.error('Aufruf: node relief-bauen.js <Arbeitsordner>'); process.exit(1); }
const BOX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'daten', 'karte.json'), 'utf8')).box;
const Z = 8, N = 2 ** Z, BREITE = 3712;   // etwa die Auflösung je Grad wie im ersten Ausschnitt (2048 px für 15°), Datei unter 1,5 MB
const tx = (lon) => Math.floor((lon + 180) / 360 * N);
const ty = (lat) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N); };
const lonVon = (x) => x / N * 360 - 180;
const latVon = (y) => { const n = Math.PI - 2 * Math.PI * y / N; return 180 / Math.PI * Math.atan(Math.sinh(n)); };
const x0 = tx(BOX[0]), x1 = tx(BOX[2]), y0 = ty(BOX[3]), y1 = ty(BOX[1]);
function hole(url, ziel) {
  return new Promise((ok, nein) => {
    if (fs.existsSync(ziel)) return ok();
    https.get(url, (res) => {
      if (res.statusCode !== 200) return nein(new Error(url + ' ' + res.statusCode));
      const teile = []; res.on('data', (d) => teile.push(d)); res.on('end', () => { fs.writeFileSync(ziel, Buffer.concat(teile)); ok(); });
    }).on('error', nein);
  });
}
(async () => {
  const kacheln = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) kacheln.push({ x, y, datei: path.join(arbeit, Z + '-' + x + '-' + y + '.png') });
  for (let i = 0; i < kacheln.length; i += 8) {
    await Promise.all(kacheln.slice(i, i + 8).map((k) => hole('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + Z + '/' + k.x + '/' + k.y + '.png', k.datei)));
  }
  const b = await chromium.launch();
  const p = await b.newPage();
  const bild = await p.evaluate(async (a) => {
    const w = a.nx * 256, h = a.ny * 256;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    for (const k of a.kacheln) {
      const img = new Image(); img.src = 'data:image/png;base64,' + k.b64; await img.decode();
      g.drawImage(img, (k.x - a.x0) * 256, (k.y - a.y0) * 256);
    }
    const d = g.getImageData(0, 0, w, h).data;
    const hoehe = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) hoehe[i] = Math.max(0, d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768);
    const aus = g.createImageData(w, h);
    const az = 315 * Math.PI / 180, alt = 45 * Math.PI / 180, zf = 1.6;
    const flach = Math.sin(alt);
    for (let y = 0; y < h; y++) {
      // Pixelgröße in Metern auf dieser Breite (Web-Mercator)
      const lat = a.latOben + (a.latUnten - a.latOben) * (y + 0.5) / h;
      const m = 40075016.7 / (a.n * 256) * Math.cos(lat * Math.PI / 180);
      for (let x = 0; x < w; x++) {
        const xl = Math.max(0, x - 1), xr = Math.min(w - 1, x + 1), yo = Math.max(0, y - 1), yu = Math.min(h - 1, y + 1);
        const dzdx = (hoehe[y * w + xr] - hoehe[y * w + xl]) / ((xr - xl) * m) * zf;
        const dzdy = (hoehe[yu * w + x] - hoehe[yo * w + x]) / ((yu - yo) * m) * zf;
        const steil = Math.atan(Math.hypot(dzdx, dzdy));
        const richtung = Math.atan2(dzdy, -dzdx);
        const licht = Math.sin(alt) * Math.cos(steil) + Math.cos(alt) * Math.sin(steil) * Math.cos(az - Math.PI / 2 - richtung);
        const e = hoehe[y * w + x];
        let v = 128 + (licht - flach) * 210 + Math.max(0, Math.min(1, (e - 1400) / 1600)) * 28;
        v = Math.max(0, Math.min(255, v));
        const i = (y * w + x) * 4; aus.data[i] = aus.data[i + 1] = aus.data[i + 2] = v; aus.data[i + 3] = 255;
      }
    }
    g.putImageData(aus, 0, 0);
    const k2 = document.createElement('canvas'); k2.width = a.breite; k2.height = Math.round(h * a.breite / w);
    const g2 = k2.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(c, 0, 0, k2.width, k2.height);
    return k2.toDataURL('image/webp', 0.72);
  }, { kacheln: kacheln.map((k) => ({ x: k.x, y: k.y, b64: fs.readFileSync(k.datei).toString('base64') })), x0, y0, nx: x1 - x0 + 1, ny: y1 - y0 + 1,
    n: N, breite: BREITE, latOben: latVon(y0), latUnten: latVon(y1 + 1) });
  await b.close();
  const r4 = (v) => Math.round(v * 10000) / 10000;
  const daten = {
    grenzen: [[r4(latVon(y1 + 1)), r4(lonVon(x0))], [r4(latVon(y0)), r4(lonVon(x1 + 1))]],
    quelle: 'Relief: Terrain Tiles (Mapzen, AWS Open Data) aus SRTM, GMTED, ETOPO1, EU-DEM (Copernicus, EU) und DGM Österreich (offene Daten Österreichs)',
    bild
  };
  const ziel = path.join(__dirname, '..', 'src', 'daten', 'relief.json');
  fs.writeFileSync(ziel, JSON.stringify(daten));
  console.log('relief.json', fs.statSync(ziel).size, 'Bytes,', kacheln.length, 'Kacheln');
})();

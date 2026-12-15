// Oberflächentest im Browser ohne Fenster (Playwright, Chromium) mit den neutralen Beispielinhalten aus test/beispiel/.
// Aufruf: node build.js --beispiel && node test/ui.js  (Bilder landen in test/out/). Eigener Chrome statt
// Playwright-Chromium: Umgebungsvariable ZT_CHROME mit dem Pfad zur chrome.exe.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('playwright-core'); } })();
const datei = 'file:///' + path.join(__dirname, '..', 'dist', 'Zenithora.html').replace(/\\/g, '/').replace(/^\//, '');
const out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });
let FEHLER = 0;
// Feste Uhr für alle Seiten: Ferien, Fristen und Termine im Test gelten so unabhängig vom Tag des Laufs.
const JETZT = new Date('2026-12-01T10:00:00');
const pruefe = (bed, text) => { if (!bed) { FEHLER++; console.log('FEHLER  ' + text); if (!process.env.ZT_WEITER) throw new Error('Fehlgeschlagen: ' + text); } else console.log('ok  ' + text); };

(async () => {
  const b = await chromium.launch(process.env.ZT_CHROME ? { executablePath: process.env.ZT_CHROME } : {});
  const neueSeite = async (opt) => { const s = await b.newPage(opt); await s.clock.setFixedTime(JETZT); return s; };
  const ohneNetz = (t) => /Failed to load resource|ERR_/.test(t);
  const fehler = [];
  const p = await neueSeite({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  p.on('pageerror', (e) => fehler.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !ohneNetz(m.text()) && fehler.push(m.text()));
  // Kartenbilder aus dem Netz sperren, wie auf claude.ai (eingebaute Karte); die Online-Karte prüft ein eigener Block unten
  await p.route(/tile\.(openstreetmap|opentopomap)\.org/, (r) => r.abort());
  await p.goto(datei);
  pruefe(await p.locator('.karte').count() >= 8, 'Ideen werden angezeigt');

  // Reise aus einer Sommer-Idee in Slowenien anlegen
  await p.click('[data-planen="so-bohinj-soca"]');
  pruefe(await p.isVisible('#ansicht-reisen'), 'Ansicht Reisen öffnet sich');
  pruefe((await p.textContent('#ansicht-reisen h2')).includes('Bohinj'), 'Reise trägt den Titel der Idee');
  pruefe(await p.inputValue('#r-von') === '2027-08-14', 'Abreise ist der 14.8. (ab Mitte August)');
  await p.click('[data-reise-tab="todos"]');
  const todos = await p.locator('ul.haken li').allTextContents();
  pruefe(todos.some((t) => t.includes('Slowenien: E-Vignette')), 'To-do E-Vignette Slowenien vorhanden');
  pruefe(todos.some((t) => t.includes('Ausweis der Tochter')), 'To-do Ausweis der Tochter vorhanden');
  pruefe(!todos.some((t) => t.includes('Tschechien')), 'kein To-do für Tschechien');
  await p.check('#todos-v00');
  pruefe(await p.locator('ul.haken li.fertig').count() === 1, 'To-do abhaken');
  await p.fill('#n-todo', 'Test-Aufgabe'); await p.fill('#n-todo-frist', '2027-07-01'); await p.click('form.neu button');
  pruefe((await p.locator('ul.haken li').allTextContents()).some((t) => t.includes('Test-Aufgabe')), 'eigenes To-do hinzufügen');

  await p.click('[data-reise-tab="packen"]');
  pruefe(await p.locator('ul.haken li').count() > 15, 'Packliste aus Vorlagen');
  pruefe(!(await p.textContent('#ansicht-reisen')).includes('Bademäntel'), 'keine Bademäntel ohne Wellness');
  await p.check('#packen-p00');
  await p.selectOption('#wer-p06', 'Tochter');
  await p.click('[data-gepackt-aus]');
  pruefe((await p.textContent('#ansicht-reisen')).includes('1 von'), 'Packstand wird gezählt');

  await p.click('[data-reise-tab="buchungen"]');
  await p.selectOption('#b-art', 'Unterkunft'); await p.fill('#b-titel', 'Ferienwohnung Stara Fužina');
  await p.fill('#b-kosten', '980'); await p.fill('#b-storno', '2027-07-15'); await p.click('.neu-buchung button');
  pruefe((await p.textContent('#ansicht-reisen')).includes('980 €'), 'Buchung mit Kosten');

  await p.click('[data-reise-tab="ueberblick"]');
  await p.fill('#r-budget', '2500'); await p.press('#r-budget', 'Tab');
  pruefe((await p.textContent('.kennzahlen')).includes('1.520 € frei'), 'Budget: 1.520 € frei');
  await p.fill('#r-von', '2027-08-16'); await p.press('#r-von', 'Tab');
  await p.click('[data-reise-tab="todos"]');
  pruefe((await p.textContent('#ansicht-reisen')).includes('09.08.2027') || (await p.textContent('#ansicht-reisen')).includes('9.8.2027'), 'Fristen rücken mit dem Datum mit');
  await p.screenshot({ path: path.join(out, 'reise.png'), fullPage: false });

  await p.click('[data-reise-tab="plan"]');
  pruefe((await p.textContent('#ansicht-reisen')).includes('nur, wenn Zenithora auf claude.ai'), 'Tagesplan: Hinweis ohne claude.ai');

  // Karte (Leaflet)
  await p.click('[data-sicht="karte"]');
  await p.waitForSelector('#lkarte .k-nadel', { state: 'attached' });
  pruefe(await p.locator('#lkarte path.k-meer').count() === 1 && await p.locator('#lkarte path.k-wasser').count() > 20 && await p.locator('#lkarte path.k-grenze').count() > 5, 'Karte zeigt Meer, Seen, Flüsse und Grenzen');
  pruefe(await p.locator('#lkarte path.k-fluss').count() > 50 && await p.locator('#lkarte img.k-relief-bild').count() === 1, 'Karte zeigt Flusslinien und Relief');
  pruefe((await p.textContent('#lkarte')).includes('ÖSTERREICH') && await p.locator('#lkarte .leaflet-control-scale').count() === 1, 'Ländernamen und Maßstab');
  pruefe(await p.locator('#lkarte .k-nadel').count() >= 8, 'Karte zeigt Ideen als Stecknadeln');
  pruefe(await p.locator('#lkarte .k-nadel.geplant').count() === 1, 'geplante Reise ist auf der Karte markiert');
  pruefe(await p.locator('#lkarte .k-text-idee.k-weg').count() >= 0 && await p.locator('#lkarte .k-text-idee:not(.k-weg)').count() >= 4, 'Übersicht: überdeckte Namen ausgeblendet, die meisten sichtbar');
  pruefe(await p.locator('#lkarte .leaflet-kStrassen-pane canvas').count() === 1, 'Straßen auf eigener Ebene');
  pruefe(await p.isHidden('#karte-bilder') && !(await p.locator('#lkarte.kacheln').count()), 'Ohne Kartenbilder aus dem Netz: eingebaute Karte, keine Auswahl');
  await p.click('#karte-strassen');
  pruefe(await p.getAttribute('#karte-strassen', 'aria-pressed') === 'false', 'Straßen ausschaltbar');
  pruefe(await p.locator('#lkarte .k-flug').count() >= 60 && await p.locator('#lkarte .k-bahn').count() >= 60, 'Große Bahnhöfe und Flughäfen auf der Karte');
  pruefe(await p.locator('#lkarte .leaflet-kBahn-pane canvas').count() === 1, 'Bahnstrecken auf eigener Ebene');
  await p.click('#karte-verkehr');
  pruefe(await p.locator('#lkarte .k-flug').count() === 0 && await p.locator('#lkarte .k-bahn').count() === 0, 'Bahnhöfe und Flughäfen ausschaltbar');
  await p.click('#karte-verkehr');
  const kv = await p.locator('#lkarte').boundingBox();
  pruefe(kv.y + kv.height <= 900 && await p.isVisible('#karte-strassen'), 'Karte ganz im Fenster, Schalter auf der Karte');
  await p.click('#karte-strassen');
  const kb = await p.locator('#lkarte').boundingBox();
  pruefe(kb.width >= 1240 && kb.height >= 740, 'Karte fast fenstergroß (' + Math.round(kb.width) + ' × ' + Math.round(kb.height) + ')');
  await p.click('.k-voll-knopf');
  const vb = await p.locator('#lkarte').boundingBox();
  pruefe(vb.x === 0 && vb.y === 0 && vb.width === 1280 && vb.height === 900, 'Vollbild füllt das Fenster');
  await p.keyboard.press('Escape');
  pruefe(!(await p.locator('#lkarte.vollbild').count()), 'Escape beendet das Vollbild');
  pruefe(await p.locator('#lkarte path.k-ring').count() === 0, 'Entfernungsringe zuerst aus');
  await p.click('#karte-ringe');
  pruefe(await p.locator('#lkarte path.k-ring').count() === 5 && (await p.textContent('#lkarte')).includes('300 km'), 'Entfernungsringe zuschaltbar');
  await p.click('#karte-ringe');
  pruefe(await p.locator('#lkarte path.k-ring-fahrt').count() === 6, 'Fahrzeit-Ringe im zweiten Schritt');
  await p.click('#karte-ringe');
  await p.locator('#lkarte .k-nadel.geplant').click({ force: true });
  pruefe((await p.textContent('#karte-info')).includes('Bohinj'), 'Punkt antippen zeigt Infos');
  pruefe((await p.textContent('#karte-info')).includes('Großer Bahnhof: Villach Hbf') && (await p.textContent('#karte-info')).includes('Ljubljana LJU'), 'Info nennt nächsten Bahnhof und Flughafen');
  pruefe(await p.locator('#karte-info a[href^="https://www.openstreetmap.org/"]').count() === 1, 'Link zu OpenStreetMap');
  const gug = await p.getAttribute('#karte-info a.gug', 'href');
  pruefe(gug === 'https://thomas-aurh.github.io/gipfel-und-gasse/#ort-46.28000_13.88000~Bohinj%20%2B%20So%C4%8Da-Tal%20(Kobarid)', 'Link zu Gipfel & Gasse mit Ort und Namen');
  pruefe((await p.textContent('#karte-weit')).includes('Málaga'), 'Málaga steht unter „weiter weg“');
  // Erst messen, wenn die Karte die Beschriftungen nach Vollbild und Ringen neu verteilt hat (sonst manchmal 0)
  await p.waitForFunction(() => document.querySelectorAll('#lkarte .k-text-idee.k-weg').length > 0, null, { timeout: 4000 }).catch(() => {});
  const wegVorher = await p.locator('#lkarte .k-text-idee.k-weg').count();
  // Zoom abwarten (Animation und Neuberechnung der Beschriftungen), statt fester Wartezeit
  for (let z = 0; z < 2; z++) { await p.click('.leaflet-control-zoom-in'); await p.waitForTimeout(400); }
  await p.waitForFunction((n) => document.querySelectorAll('#lkarte .k-text-idee.k-weg').length < n, wegVorher, { timeout: 4000 }).catch(() => {});
  pruefe(await p.locator('#lkarte .k-text-idee').count() >= 8 && await p.locator('#lkarte .k-text-idee.k-weg').count() <= wegVorher, 'Beschriftungen der Ideen; beim Heranzoomen weniger verdeckt');
  const vorher = await p.locator('#lkarte .leaflet-tooltip').count();
  await p.click('[data-sicht="karte"]');
  pruefe(await p.locator('#lkarte .leaflet-tooltip').count() === vorher, 'Neuzeichnen stapelt keine Beschriftungen');
  await p.screenshot({ path: path.join(out, 'karte.png'), fullPage: false });

  // Kalender und Rückblick
  await p.click('[data-sicht="reisen"]');
  await p.click('[data-reise-tab="ueberblick"]');
  pruefe((await p.getAttribute('.vor-ort a.gug', 'href')).startsWith('https://thomas-aurh.github.io/gipfel-und-gasse/#ort-46.28000_13.88000~'), 'Reise: Touren vor Ort in Gipfel & Gasse');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-ics]')]);
  const ics = fs.readFileSync(await dl.path(), 'utf8');
  pruefe(dl.suggestedFilename().endsWith('.ics') && /BEGIN:VCALENDAR/.test(ics) && /SUMMARY:To-do: Slowenien: E-Vignette kaufen/.test(ics) && /TRIGGER:-PT15H/.test(ics), 'Kalenderdatei mit To-dos und Erinnerung');
  pruefe(/SUMMARY:Letzter Tag kostenlos stornieren: Ferienwohnung Stara Fužina/.test(ics) && /DTSTART;VALUE=DATE:20270816/.test(ics), 'Kalender: Storno-Frist und Reisedatum');
  await p.click('[data-reise-tab="rueckblick"]');
  await p.click('[data-rb-stern="0"][data-wert="5"]');
  await p.click('[data-rb-stern="2"][data-wert="4"]');
  await p.click('[data-rb-nochmal="ja"]');
  await p.fill('#rb-gut', 'Mostnica-Klamm'); await p.press('#rb-gut', 'Tab');
  pruefe(await p.locator('.stern-wahl[aria-pressed="true"]').count() === 9, 'Sterne im Rückblick');
  await p.click('[data-rb-archiv]');
  pruefe((await p.textContent('#ansicht-reisen')).includes('Steht im Archiv'), 'Ins Archiv übernommen');
  await p.click('[data-sicht="familie"]');
  pruefe((await p.textContent('.archiv')).includes('Bohinj') && (await p.textContent('.archiv')).includes('★ 4,5'), 'Archiv zeigt Reise mit Sternen');
  pruefe((await p.textContent('#ansicht-familie')).includes('Aus euren Rückblicken'), 'Vorlieben aus dem Rückblick');
  await p.click('[data-sicht="ideen"]');
  pruefe(!(await p.isVisible('#idee-so-bohinj-soca')) && (await p.textContent('#treffer')).includes('schon besucht'), 'Besuchtes Ziel wird ausgeblendet');

  // Profil: anderer Wohnort, auf der Karte gewählt
  await p.click('[data-sicht="familie"]');
  await p.fill('#pf-wohnort', 'Memmingen'); await p.press('#pf-wohnort', 'Tab');
  await p.click('[data-wohnort-waehlen]');
  pruefe(await p.isVisible('#wohnort-banner'), 'Wohnort wählen: Hinweis über der Karte');
  const box = await p.locator('#lkarte').boundingBox();
  await p.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.6);
  pruefe((await p.textContent('.k-text-heim')).includes('Memmingen'), 'Wohnort auf der Karte gesetzt');
  await p.click('[data-sicht="ideen"]');
  pruefe((await p.textContent('#raster')).includes('≈') && (await p.textContent('#raster')).includes('ab Memmingen'), 'Fahrzeit geschätzt ab neuem Wohnort');
  await p.click('[data-sicht="familie"]');
  await p.click('[data-profil-zurueck="fragen"]'); await p.click('[data-profil-zurueck="ja"]');
  pruefe((await p.inputValue('#pf-wohnort')) === 'Beispielstadt', 'Profil zurückgesetzt');

  // Ferien als eigener Menüpunkt
  pruefe(!(await p.isVisible('#naechste')), 'Startseite ohne Countdown und Ferienleiste');
  await p.click('[data-sicht="ferien"]');
  pruefe(await p.locator('.band .block.reisezeit').count() >= 3, 'Jahresband zeigt Reisezeiten');
  pruefe(await p.locator('.band .block.reise').count() === 1, 'Jahresband zeigt die geplante Reise');
  await p.click('[data-zeit-ideen="sommer"]');
  pruefe(await p.isVisible('#ansicht-ideen') && (await p.textContent('#treffer')).includes('für Sommer'), '„Ideen ansehen“ filtert nach Sommer');
  pruefe((await p.textContent('#filter-zahl')) === '1 aktiv', 'Filter zeigt „1 aktiv“');
  await p.click('#filter-weg');
  pruefe((await p.textContent('#treffer')).startsWith('8 von 8'), 'Filter zurücksetzen');
  pruefe(await p.locator('.karte .motiv svg').count() >= 8, 'Karten haben Motive');

  // Reise löschen
  await p.click('[data-sicht="reisen"]');
  pruefe((await p.textContent('#ansicht-reisen h2')).includes('Bohinj'), 'Reiter Reisen öffnet die zuletzt angesehene Reise');
  await p.click('[data-reise-oeffnen=""]');
  await p.click('.reise-kachel');
  await p.click('[data-reise-loeschen="fragen"]'); await p.click('[data-reise-loeschen="ja"]');
  pruefe((await p.textContent('#ansicht-reisen')).includes('Noch keine Reise'), 'Reise löschen');

  // Handybreite dunkel
  const h = await neueSeite({ viewport: { width: 400, height: 860 }, colorScheme: 'dark' });
  h.on('pageerror', (e) => fehler.push(e.message));
  await h.goto(datei);
  pruefe((await h.evaluate(() => getComputedStyle(document.querySelector('.nav')).position)) === 'fixed', 'Handy: Menü als Leiste unten');
  pruefe(!(await h.evaluate(() => document.getElementById('filter-klappe').open)), 'Handy: Filter eingeklappt');
  await h.screenshot({ path: path.join(out, 'handy-start.png') });
  await h.click('[data-planen="we-erding-freising"]');
  pruefe(await h.evaluate(() => document.documentElement.scrollWidth) <= 400, 'Handy: kein seitliches Scrollen (Reise)');
  await h.screenshot({ path: path.join(out, 'handy-reise.png') });
  await h.click('[data-reise-tab="packen"]');
  pruefe((await h.textContent('#ansicht-reisen')).includes('Bademäntel'), 'Wellness-Reise packt Bademäntel');
  await h.click('[data-sicht="ferien"]');
  pruefe(await h.evaluate(() => document.documentElement.scrollWidth) <= 400, 'Handy: kein seitliches Scrollen (Ferien)');
  await h.screenshot({ path: path.join(out, 'handy-ferien.png') });
  await h.click('[data-sicht="karte"]');
  pruefe(await h.evaluate(() => document.documentElement.scrollWidth) <= 400, 'Handy: kein seitliches Scrollen (Karte)');
  await h.screenshot({ path: path.join(out, 'handy-karte.png') });

  // Online-Karte (Mischlösung): Kartenbilder laden dürfen -> OpenStreetMap wie in Gipfel & Gasse, umschaltbar
  const o = await neueSeite({ viewport: { width: 1280, height: 900 } });
  o.on('pageerror', (e) => fehler.push(e.message));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
  const geladen = [];
  await o.route(/tile\.(openstreetmap|opentopomap)\.org/, (r) => { geladen.push(r.request().url()); r.fulfill({ status: 200, contentType: 'image/png', body: png }); });
  await o.goto(datei);
  await o.click('[data-sicht="karte"]');
  await o.waitForSelector('#lkarte.kacheln', { timeout: 5000 });
  pruefe(await o.isVisible('#karte-bilder') && await o.getAttribute('[data-kartenbild="osm"]', 'aria-pressed') === 'true', 'Online-Karte: OpenStreetMap gewählt, Auswahl sichtbar');
  await o.waitForTimeout(500);
  pruefe(geladen.some((u) => /tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png/.test(u)) && (await o.textContent('.leaflet-control-attribution')).includes('OpenStreetMap'), 'Online-Karte: Kacheln geladen, Namensnennung');
  pruefe(await o.isHidden('.leaflet-kRelief-pane') && await o.isHidden('#karte-strassen') && await o.locator('#lkarte .k-nadel').count() >= 8, 'Online-Karte: eingebaute Grundkarte aus, Nadeln bleiben');
  await o.click('[data-kartenbild="topo"]'); await o.waitForTimeout(400);
  pruefe(geladen.some((u) => /opentopomap/.test(u)), 'Wanderkarte (OpenTopoMap) umschaltbar');
  await o.click('[data-kartenbild="eigen"]');
  pruefe(!(await o.locator('#lkarte.kacheln').count()) && (await o.evaluate(() => getComputedStyle(document.querySelector('.leaflet-kRelief-pane')).display)) === 'block' && !(await o.locator('.leaflet-control-attribution').count()), 'Zurück zur eingebauten Karte');
  await o.close();

  // Vorschläge von Claude je Ferien (Fähigkeit sample nachgebildet)
  const v = await neueSeite({ viewport: { width: 1280, height: 900 } });
  v.on('pageerror', (e) => fehler.push(e.message));
  await v.addInitScript(() => {
    const antwort = { ideen: [
      { titel: 'Achensee mit Zahnradbahn', region: 'Tirol', land: 'at', koord: [47.45, 11.71], arten: ['see', 'berg', 'quatsch'], anreise: 'auto', fahrzeit_h: 1.4,
        dauer: '4–5 Tage', warum: 'Kurze Anfahrt, See mit Schiff und Dampfzahnradbahn.', highlights: ['Schifffahrt', 'Zahnradbahn'], nachsehen: ['Fährt die Bahn im Mai?'] },
      { titel: 'Schwäbische Alb', region: 'Baden-Württemberg', land: 'DE', koord: [999, 9.4], arten: ['natur'], anreise: 'bahn', fahrzeit_h: 3, dauer: '5 Tage', warum: 'Höhlen und Burgen.', highlights: [] },
      { titel: 'Bodensee-Ostufer', region: 'Vorarlberg', land: 'AT', koord: [47.5, 9.74], arten: ['see'], anreise: 'auto', fahrzeit_h: 2.5, dauer: '5 Tage', warum: 'Promenaden.', highlights: ['Pfänderbahn'] },
      { titel: 'Krumau', region: 'Südböhmen', land: 'CZ', koord: [48.81, 14.32], arten: ['stadt'], anreise: 'auto', fahrzeit_h: 4, dauer: '4 Tage', warum: 'Altstadt.', highlights: [] }
    ] };
    window.__prompts = [];
    window.claude = { use: (n) => Promise.resolve(n === 'sample' ? (prompt, opt) => {
      window.__prompts.push(prompt);
      opt.onText({ text: '{"ideen"' });
      return new Promise((ok) => setTimeout(() => ok({ text: 'Hier: ' + JSON.stringify(antwort) }), 150));
    } : null) };
  });
  await v.goto(datei);
  await v.click('[data-sicht="ferien"]');
  const vsKnopf = v.locator('article.termin-zeile.reisezeit [data-vs-offen]').first();
  pruefe((await vsKnopf.textContent()).includes('Ideen von Claude'), 'Ferien: Knopf „Ideen von Claude“');
  pruefe(await v.locator('#ferien-weihnachten-2026.reisezeit [data-vs-offen]').count() === 1, 'Weihnachten ist Reisezeit mit Knopf');
  await vsKnopf.click();
  await v.fill('.vorschlag-bereich input', 'eher Berge');
  await v.click('.vorschlag-form button[type="submit"]');
  await v.waitForSelector('.vorschlag', { timeout: 5000 });
  const pr = await v.evaluate(() => window.__prompts[0]);
  pruefe(pr.includes('Genau 4 Vorschläge') && pr.includes('schon_in_der_sammlung') && pr.includes('Bohinj') && pr.includes('eher Berge') && pr.includes('Hallstatt'), 'Prompt mit Profil, Sammlung, Sperrwörtern und Wunsch');
  pruefe(await v.locator('.vorschlag').count() === 4 && (await v.textContent('.vorschlag-bereich')).includes('nicht geprüft'), 'Vier Vorschläge, als ungeprüft markiert');
  const erste = await v.textContent('.vorschlag >> nth=0');
  pruefe(erste.includes('Österreich') && erste.includes('Fährt die Bahn im Mai?') && !erste.includes('quatsch') && erste.includes('≈ 1½ Std. Fahrt'), 'Vorschlag: Land, Nachsehen, nur gültige Arten, Fahrzeit');
  pruefe(await v.locator('.vorschlag >> nth=1').locator('a.gug').count() === 0, 'Ungültige Koordinaten: kein Kartenlink');
  await v.click('.vorschlag >> nth=1 >> [data-vs-weg]');
  pruefe(await v.locator('.vorschlag').count() === 3, 'Vorschlag verwerfen');
  await v.click('.vorschlag >> nth=0 >> [data-vs-merken]');
  pruefe((await v.textContent('.vorschlag >> nth=0')).includes('bei den Einfällen'), 'Vorschlag als Einfall gemerkt');
  await v.screenshot({ path: path.join(out, 'vorschlaege.png'), fullPage: false });
  await v.reload();
  await v.click('[data-sicht="ferien"]');
  pruefe((await v.locator('article.termin-zeile.reisezeit [data-vs-offen]').first().textContent()).includes('3 Vorschläge von Claude'), 'Vorschläge bleiben gespeichert');
  await v.click('[data-sicht="merkliste"]');
  pruefe((await v.textContent('#einfaelle')).includes('Achensee') && (await v.textContent('#einfaelle')).includes('von Claude, ungeprüft'), 'Einfall von Claude in der Merkliste');
  await v.close();

  // Grundfunktionen 11.11.: Reise aus Ferien, Buchungshinweis, Buchung bearbeiten, Packliste als Text, Jahresbudget, Kinderansicht
  const g = await neueSeite({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  g.on('pageerror', (e) => fehler.push(e.message));
  await g.goto(datei);
  pruefe(await g.locator('[data-zeit="weihnachten"]').count() === 0 && await g.locator('[data-zeit="pfingsten"]').count() === 1, 'Filter zeigt nur Reisezeiten mit Ideen');
  await g.click('[data-sicht="ferien"]');
  const wtext = await g.textContent('#ferien-weihnachten-2026');
  pruefe(wtext.includes('Unterkunft') && wtext.includes('Noch keine Ideen für diese Ferien'), 'Weihnachten: Buchungshinweis und Hinweis ohne Ideen');
  pruefe((await g.textContent('#ferien-sommer-2027')).includes('Unterkunft am besten buchen bis') || (await g.textContent('#ferien-sommer-2027')).includes('Unterkunft jetzt buchen'), 'Sommer: Buchungshinweis mit Datum');
  await g.click('#ferien-weihnachten-2026 [data-neue-reise]');
  pruefe((await g.textContent('#ansicht-reisen h2')).includes('Weihnachtsferien 2026') && await g.inputValue('#r-von') === '2026-12-24' && await g.inputValue('#r-bis') === '2026-12-30', 'Reise aus den Weihnachtsferien angelegt (7 Tage)');
  await g.click('[data-reise-tab="todos"]');
  const wtodos = await g.textContent('#ansicht-reisen');
  pruefe(wtodos.includes('Skikurs') && wtodos.includes('Feiertage (24.') && !wtodos.includes('Vignette') && !wtodos.includes('Karfreitag'), 'Winter-To-dos ohne Ziel: nur die zur Reisezeit');
  await g.click('[data-reise-tab="packen"]');
  pruefe((await g.textContent('#ansicht-reisen')).includes('Schneehose') && (await g.textContent('#ansicht-reisen')).includes('Mütze und Handschuhe'), 'Winter-Packliste');
  await g.check('#packen-p00');
  await g.click('[data-pack-text]');
  const pt = await g.inputValue('#pack-text');
  pruefe(pt.startsWith('Packliste: Weihnachtsferien 2026') && pt.includes('[x] Ausweise') && pt.includes('[ ] Schneehose'), 'Packliste als Text mit Haken');
  const [pdl] = await Promise.all([g.waitForEvent('download'), g.click('[data-pack-datei]')]);
  pruefe(pdl.suggestedFilename() === 'packliste-weihnachtsferien-2026.txt' && fs.readFileSync(await pdl.path(), 'utf8') === pt, 'Packliste als Datei');
  await g.click('[data-reise-tab="buchungen"]');
  await g.fill('#b-titel', 'Ferienwohnung Testdorf'); await g.fill('#b-kosten', '500'); await g.click('.neu-buchung button[type="submit"]');
  await g.click('[data-buchung-bearbeiten]');
  pruefe(await g.inputValue('#b-titel') === 'Ferienwohnung Testdorf' && await g.inputValue('#b-kosten') === '500', 'Buchung bearbeiten: Formular vorbefüllt');
  await g.fill('#b-kosten', '650'); await g.fill('#b-nummer', 'AB-12'); await g.click('.neu-buchung button[type="submit"]');
  const bt = await g.textContent('#ansicht-reisen');
  pruefe(await g.locator('ul.buchungen li').count() === 1 && bt.includes('650 €') && bt.includes('Nr. AB-12') && !bt.includes('Buchung bearbeiten'), 'Buchung geändert, nicht doppelt');
  await g.click('[data-reise-tab="ueberblick"]');
  await g.fill('#r-budget', '1200'); await g.press('#r-budget', 'Tab');
  await g.click('[data-reise-oeffnen=""]');
  const jb = await g.textContent('.jahresbudget');
  pruefe(jb.includes('2026') && jb.includes('650 €') && jb.includes('1.200 €') && jb.includes('davon offen 650 €'), 'Jahresbudget: gebucht, geplant, offen');
  pruefe((await g.textContent('.reise-kachel')).includes('gebucht 650 €'), 'Reisekachel zeigt die gebuchte Summe');
  await g.click('[data-sicht="ferien"]');
  pruefe(await g.locator('#ferien-weihnachten-2026 [data-reise-oeffnen]').count() === 1, 'Ferien: „Zur Reise“ statt „Reise anlegen“');
  await g.click('[data-sicht="ideen"]');
  await g.click('[data-kind="an"]');
  pruefe(await g.locator('.kind-karte').count() >= 6 && await g.isHidden('#filter-klappe'), 'Ansicht für Kinder: große Karten ohne Filter');
  await g.click('.kind-karte >> nth=0 >> .kind-stern');
  pruefe(await g.getAttribute('.kind-karte >> nth=0 >> .kind-stern', 'aria-pressed') === 'true' && (await g.textContent('#treffer')).includes('1 Stern'), 'Kinderstern vergeben');
  await g.screenshot({ path: path.join(out, 'kinder.png'), fullPage: false });
  await g.click('[data-kind="aus"]');
  pruefe(await g.isVisible('#filter-klappe') && await g.locator('.karte .stern[aria-pressed="true"]').count() === 1, 'Zurück: Kinderstern steht bei der Idee');
  await g.close();

  // Tagesplan: Link zu Gipfel & Gasse je Tag (sample nachgebildet), ungültige Koordinate fällt aufs Ziel zurück
  const t = await neueSeite({ viewport: { width: 1280, height: 900 } });
  t.on('pageerror', (e) => fehler.push(e.message));
  await t.addInitScript(() => {
    const plan = { tage: [
      { datum: '2027-08-14', ort: 'Bohinj', koord: [46.2771, 13.8908], titel: 'Anreise', vormittag: 'Fahrt', nachmittag: 'See', abend: 'Essen', schlechtwetter: 'Museum' },
      { datum: '2027-08-15', ort: 'Irgendwo', koord: [10, 10], titel: 'Klamm', vormittag: 'Mostnica', nachmittag: 'Baden', abend: '', schlechtwetter: 'Höhle' }
    ], hinweise: ['Öffnungszeiten prüfen'] };
    window.claude = { use: (n) => Promise.resolve(n === 'sample' ? (prompt, opt) => { window.__planPrompt = prompt; return Promise.resolve({ text: JSON.stringify(plan) }); } : null) };
  });
  await t.goto(datei);
  await t.click('[data-planen="so-bohinj-soca"]');
  await t.click('[data-reise-tab="plan"]');
  await t.click('form[data-plan] button[type="submit"]');
  await t.waitForSelector('.tag a.gug');
  const tl = await t.locator('.tag a.gug').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  pruefe(tl.length === 2 && tl[0].includes('#ort-46.27710_13.89080~Bohinj') && tl[1].includes('#ort-46.28000_13.88000~Irgendwo'), 'Tagesplan: Tourlink je Tag, ungültige Koordinate aufs Ziel');
  pruefe((await t.evaluate(() => window.__planPrompt)).includes('"koord"'), 'Tagesplan-Prompt fragt nach der Koordinate');
  await t.close();

  // Reise-Alltag (1.12.2026): Suche, Countdown, Wetter, Unterkunft, Notfall, Ablauf, Sicherung
  const a = await neueSeite({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  a.on('pageerror', (e) => fehler.push(e.message));
  a.on('console', (m) => m.type() === 'error' && !ohneNetz(m.text()) && fehler.push(m.text()));
  const isoTag = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const tage = [...Array(16)].map((_, n) => { const d = new Date(JETZT); d.setDate(d.getDate() + n); return isoTag(d); });
  let wetterAbrufe = 0;
  await a.route(/api\.open-meteo\.com/, (r) => {
    wetterAbrufe++;
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ daily: {
      time: tage, weather_code: tage.map((_, n) => (n % 2 ? 61 : 0)), temperature_2m_max: tage.map(() => 21.4), temperature_2m_min: tage.map(() => 9.6), precipitation_probability_max: tage.map(() => 30) } }) });
  });
  await a.goto(datei);
  await a.fill('#f-suche', 'klamm');
  const nKlamm = await a.locator('.karte').count();
  pruefe(nKlamm >= 1 && nKlamm < 8 && (await a.textContent('#treffer')).startsWith(nKlamm + ' von 8'), 'Suche filtert die Ideen (' + nKlamm + ' mit „klamm“)');
  await a.fill('#f-suche', 'slowenien');
  pruefe(await a.isVisible('#idee-so-bohinj-soca'), 'Suche findet über den Ländernamen');
  await a.fill('#f-suche', 'xyzunbekannt');
  pruefe((await a.textContent('#raster')).includes('der Suche'), 'Suche ohne Treffer: Hinweis');
  await a.click('#filter-weg');
  pruefe(await a.inputValue('#f-suche') === '' && await a.locator('.karte').count() === 8, 'Filter zurücksetzen leert die Suche');

  await a.click('[data-planen="so-bohinj-soca"]');
  pruefe(/noch \d+ Tage/.test(await a.textContent('#ansicht-reisen p.leise.zahl')), 'Countdown bis zur Abreise');
  pruefe((await a.textContent('#ansicht-reisen')).includes('Wetterbericht') && (await a.textContent('#ansicht-reisen')).includes('Kommt ab') && wetterAbrufe === 0, 'Wetter: nur Hinweis, solange die Reise weit weg ist');
  await a.fill('#r-von', tage[2]); await a.press('#r-von', 'Tab');
  await a.fill('#r-bis', tage[6]); await a.press('#r-bis', 'Tab');
  await a.click('[data-reise-tab="ueberblick"]');
  await a.waitForSelector('ul.wetter li', { timeout: 5000 });
  const wt = await a.textContent('ul.wetter');
  pruefe(await a.locator('ul.wetter li').count() === 5 && wt.includes('21° / 10°') && wt.includes('leichter Regen') && wt.includes('Regen 30 %'), 'Wetterbericht für die fünf Reisetage');
  pruefe((await a.textContent('#ansicht-reisen p.leise.zahl')).includes('noch 2 Tage'), 'Countdown nach Datumsänderung');
  await a.fill('#u-name', 'FeWo Seeblick'); await a.press('#u-name', 'Tab');
  await a.fill('#u-adresse', 'Stara Fužina 1, Bohinj'); await a.press('#u-adresse', 'Tab');
  await a.fill('#u-telefon', '+386 1 234 567'); await a.press('#u-telefon', 'Tab');
  await a.fill('#u-ein', '15:00');
  pruefe(await a.locator('.unterkunft a[href^="https://www.openstreetmap.org/search?query="]').count() === 1 && await a.locator('.unterkunft a[href="tel:+3861234567"]').count() === 1, 'Unterkunft: Adresse als Kartenlink, Telefon zum Anrufen');
  pruefe((await a.textContent('details.notfall')).includes('Slowenien') && await a.locator('details.notfall a[href="tel:113"]').count() === 1 && (await a.textContent('details.notfall')).includes('Krankenversicherungskarte'), 'Notfallnummern für Slowenien');

  await a.locator('details.notfall summary').click();
  await a.screenshot({ path: path.join(out, 'alltag.png'), fullPage: true });
  await a.click('[data-reise-tab="ablauf"]');
  pruefe(await a.inputValue('#a-tag') === tage[2], 'Ablauf: Tag mit der Abreise vorbelegt');
  await a.fill('#a-zeit', '15:00'); await a.fill('#a-was', 'Check-in Ferienwohnung'); await a.fill('#a-wo', 'Schlüsselbox'); await a.click('.neu-ablauf button[type="submit"]');
  await a.fill('#a-zeit', '07:30'); await a.fill('#a-was', 'Abfahrt zu Hause'); await a.click('.neu-ablauf button[type="submit"]');
  pruefe((await a.locator('ul.ablauf .ablauf-zeit').allTextContents()).join(',') === '07:30,15:00', 'Ablauf nach Uhrzeit sortiert');
  await a.click('[data-reise-tab="ueberblick"]');
  pruefe(await a.inputValue('#u-name') === 'FeWo Seeblick' && await a.inputValue('#u-ein') === '15:00', 'Unterkunft gespeichert');
  const [dA] = await Promise.all([a.waitForEvent('download'), a.click('[data-ics]')]);
  const icsA = fs.readFileSync(await dA.path(), 'utf8');
  pruefe(icsA.includes('DTSTART:' + tage[2].replace(/-/g, '') + 'T073000') && icsA.includes('SUMMARY:Abfahrt zu Hause') && icsA.includes('TRIGGER:-PT1H'), 'Kalender: Ablauf mit Uhrzeit und Erinnerung');

  await a.click('[data-sicht="familie"]');
  pruefe((await a.textContent('.sicherung-stand.alt')).includes('noch keine Sicherung'), 'Sicherung: Hinweis, dass auf diesem Gerät noch keine gespeichert ist');
  const [dS] = await Promise.all([a.waitForEvent('download'), a.click('[data-sicherung="speichern"]')]);
  await a.waitForSelector('.sicherung-stand:not(.alt)');
  pruefe((await a.textContent('.sicherung-stand')).includes('Letzte Sicherung auf diesem Gerät: heute'), 'Sicherung: Datum der letzten Sicherung');
  const sicherDatei = await dS.path(), sich = JSON.parse(fs.readFileSync(sicherDatei, 'utf8'));
  const rid = Object.keys(sich.dokumente.reisen || {})[0];
  pruefe(sich.format === 'zenithora-sicherung' && dS.suggestedFilename().startsWith('zenithora-sicherung-') && rid && sich.dokumente.reisen[rid].unterkunft.name === 'FeWo Seeblick' &&
    Object.keys(sich.dokumente['reisen/' + rid + '/listen'].ablauf.items).length === 2, 'Sicherung enthält Reise, Unterkunft und Ablauf');
  await a.click('[data-sicht="reisen"]'); await a.click('[data-reise-loeschen="fragen"]'); await a.click('[data-reise-loeschen="ja"]');
  await a.click('[data-sicht="familie"]');
  await a.setInputFiles('#sicherung-datei', sicherDatei);
  await a.waitForSelector('[data-sicherung="ja"]');
  await a.click('[data-sicherung="ja"]');
  await a.click('[data-sicht="reisen"]');
  pruefe(await a.locator('.reise-kachel').count() === 1, 'Sicherung eingelesen: gelöschte Reise ist wieder da');
  await a.click('.reise-kachel'); await a.click('[data-reise-tab="ablauf"]');
  pruefe(await a.locator('ul.ablauf li').count() === 2, 'Sicherung eingelesen: Ablauf ist wieder da');
  await a.click('[data-sicht="familie"]');
  const falsch = path.join(out, 'keine-sicherung.json'); fs.writeFileSync(falsch, '{"x":1}');
  await a.setInputFiles('#sicherung-datei', falsch);
  await a.waitForSelector('#ansicht-familie p.rot');
  pruefe((await a.textContent('#ansicht-familie')).includes('keine Sicherung aus Zenithora'), 'Fremde Datei wird abgelehnt');
  await a.close();

  // Info-Feld der Karte nach unten wegziehen (Handy, 1.12.2026)
  const w = await neueSeite({ viewport: { width: 400, height: 860 } });
  w.on('pageerror', (e) => fehler.push(e.message));
  await w.route(/tile\.(openstreetmap|opentopomap)\.org/, (r) => r.abort());
  await w.goto(datei);
  await w.click('[data-sicht="karte"]');
  await w.waitForSelector('#lkarte .k-nadel', { state: 'attached' });
  await w.locator('#lkarte .k-nadel').first().click({ force: true });
  await w.waitForSelector('#karte-info:not([hidden])');
  const zieh = async (weit) => {
    const k = await w.locator('#karte-info .karte-info b').first().boundingBox();
    await w.mouse.move(k.x + 5, k.y + 5); await w.mouse.down();
    for (let n = 1; n <= 6; n++) { await w.mouse.move(k.x + 5, k.y + 5 + weit * n / 6); await w.waitForTimeout(40); }
    await w.mouse.up();
  };
  await zieh(25);
  pruefe(await w.isVisible('#karte-info') && (await w.getAttribute('#karte-info', 'style') || '').indexOf('translate') < 0, 'Info-Feld: kurz gezogen federt zurück');
  await zieh(160);
  pruefe(await w.isHidden('#karte-info'), 'Info-Feld: nach unten gezogen schließt es');
  await w.close();

  // Gipfel & Gasse direkt in der App öffnen (Android-App nachgebildet, 1.12.2026)
  const ga = await neueSeite({ viewport: { width: 400, height: 860 } });
  ga.on('pageerror', (e) => fehler.push(e.message));
  await ga.addInitScript(() => {
    window.__geoeffnet = []; window.__fenster = [];
    window.ztOeffne = (u) => window.__geoeffnet.push(u);
    window.open = (u) => { window.__fenster.push(u); return null; };
    window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener: () => Promise.resolve({ remove() {} }), getLaunchUrl: () => Promise.resolve(null) } } };
  });
  await ga.goto(datei);
  await ga.click('[data-planen="so-bohinj-soca"]');
  await ga.click('.vor-ort a.gug');
  pruefe((await ga.evaluate(() => window.__geoeffnet[0])) === 'gipfelundgasse://ort/46.28000_13.88000~Bohinj%20%2B%20So%C4%8Da-Tal%20(Kobarid)', 'App: Link geht an die App Gipfel & Gasse');
  await ga.waitForTimeout(1700);
  pruefe(String(await ga.evaluate(() => window.__fenster[0])).startsWith('https://thomas-aurh.github.io/gipfel-und-gasse/#ort-46.28000_13.88000'), 'App fehlt: nach kurzer Zeit die Web-Seite');
  await ga.close();
  const gb = await neueSeite({ viewport: { width: 400, height: 860 }, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' });
  gb.on('pageerror', (e) => fehler.push(e.message));
  await gb.addInitScript(() => { window.__geoeffnet = []; window.ztOeffne = (u) => window.__geoeffnet.push(u); });
  await gb.goto(datei);
  await gb.click('[data-planen="so-bohinj-soca"]');
  await gb.click('.vor-ort a.gug');
  const intent = await gb.evaluate(() => window.__geoeffnet[0]);
  const iv = String(intent || '');
  pruefe(iv.startsWith('intent://ort/46.28000_13.88000~Bohinj') && iv.includes('#Intent;scheme=gipfelundgasse;package=io.github.thomasaurh.gipfelundgasse;S.browser_fallback_url=https%3A%2F%2Fthomas-aurh.github.io%2Fgipfel-und-gasse%2F') && iv.endsWith(';end'),'Browser auf Android: intent-Link mit Web-Seite als Ersatz');
  await gb.close();

  // Zusammenspiel mit Gipfel & Gasse (1.12.2026): Reise übergeben, Merkliste als Reiseziele, Tour im Ablauf, Einfall empfangen
  const nutzlast = (u, vor) => { const i = u.indexOf(vor); return i < 0 ? null : JSON.parse(Buffer.from(u.slice(i + vor.length), 'base64url').toString('utf8')); };
  const za = await neueSeite({ viewport: { width: 400, height: 860 } });
  za.on('pageerror', (e) => fehler.push(e.message));
  await za.addInitScript(() => {
    window.__geoeffnet = []; window.__fenster = []; window.__appLinks = [];
    window.ztOeffne = (u) => window.__geoeffnet.push(u);
    window.open = (u) => { window.__fenster.push(u); return null; };
    window.Capacitor = { isNativePlatform: () => true, Plugins: { App: {
      addListener: (n, cb) => { if (n === 'appUrlOpen') window.__appLinks.push(cb); return Promise.resolve({ remove() {} }); },
      getLaunchUrl: () => Promise.resolve(null) } } };
  });
  await za.goto(datei);
  await za.click('[data-stimme="dafuer"][data-id="so-bohinj-soca"]');
  await za.click('[data-planen="so-bohinj-soca"]');
  await za.fill('#u-name', 'FeWo Test'); await za.press('#u-name', 'Tab');
  await za.fill('#u-adresse', 'Teststraße 1, Testdorf'); await za.press('#u-adresse', 'Tab');
  await za.click('[data-gug-reise]');
  const ru = await za.evaluate(() => window.__geoeffnet[window.__geoeffnet.length - 1]);
  const rn = nutzlast(ru, 'gipfelundgasse://anker/reise-');
  pruefe(rn && rn.v === 1 && rn.quelle === 'zenithora' && rn.titel.includes('Bohinj') && rn.von === '2027-08-14' && rn.ziele.length === 1 && rn.ziele[0].lat === 46.28 &&
    rn.unterkunft.name === 'FeWo Test' && rn.unterkunft.adresse === 'Teststraße 1, Testdorf' && /^[A-Za-z0-9_-]+$/.test(rn.id), 'Reise an Gipfel & Gasse: App-Link mit Ziel, Zeitraum und Unterkunft');
  await za.waitForTimeout(1700);
  pruefe(String(await za.evaluate(() => window.__fenster[window.__fenster.length - 1])).startsWith('https://thomas-aurh.github.io/gipfel-und-gasse/#reise-'), 'Reise: ohne App die Web-Seite von Gipfel & Gasse');

  await za.click('[data-reise-tab="ablauf"]');
  await za.fill('#a-was', 'Klammrunde'); await za.fill('#a-zeit', '10:00');
  await za.fill('#a-link', 'https://thomas-aurh.github.io/gipfel-und-gasse/#tour-wandern-46.29000_13.89000~46.30000_13.90000');
  await za.click('.neu-ablauf button[type="submit"]');
  await za.click('ul.ablauf a.gug');
  pruefe((await za.evaluate(() => window.__geoeffnet[window.__geoeffnet.length - 1])) === 'gipfelundgasse://anker/tour-wandern-46.29000_13.89000~46.30000_13.90000' &&
    (await za.textContent('ul.ablauf')).includes('Tour in Gipfel & Gasse'), 'Ablauf: Tour aus Gipfel & Gasse öffnet die App');

  await za.click('[data-sicht="merkliste"]');
  await za.click('[data-gug-ziele]');
  const zn = nutzlast(await za.evaluate(() => window.__geoeffnet[window.__geoeffnet.length - 1]), 'gipfelundgasse://anker/ziele-');
  pruefe(zn && zn.id === 'merkliste' && zn.liste === 'Zenithora – Merkliste' && zn.ziele.length === 1 && zn.ziele[0].name.includes('Bohinj'), 'Merkliste als Reiseziele an Gipfel & Gasse');

  const einfall = Buffer.from(JSON.stringify({ v: 1, quelle: 'gipfelundgasse', titel: 'Testklamm <b>', lat: 47.512345678, lon: 11.2, notiz: 'Wasserfall', link: 'https://example.org/x' }), 'utf8').toString('base64url');
  await za.evaluate((u) => window.__appLinks.forEach((cb) => cb({ url: u })), 'zenithora://einfall/' + einfall);
  await za.waitForSelector('.einfall-frage');
  pruefe((await za.textContent('.einfall-frage')).includes('Testklamm <b>') && await za.locator('.einfall-frage b b').count() === 0, 'Einfall aus Gipfel & Gasse: Rückfrage, Text nicht als HTML');
  await za.click('[data-einfall-neu="ja"]');
  const ef = await za.textContent('#einfaelle');
  pruefe(ef.includes('Testklamm') && ef.includes('aus Gipfel & Gasse') && await za.locator('#einfaelle a[href*="mlat=47.51235"]').count() === 1 && await za.isHidden('.einfall-frage'), 'Einfall gemerkt, mit Kartenlink');
  await za.evaluate((u) => window.__appLinks.forEach((cb) => cb({ url: u })), 'zenithora://einfall/' + Buffer.from('kaputt').toString('base64url'));
  pruefe(!(await za.locator('.einfall-frage').count()), 'Kaputter Einfall-Link: keine Rückfrage');
  // Rückblick aus Gipfel & Gasse nach der Reise
  const rueck = (o) => 'zenithora://rueckblick/' + Buffer.from(JSON.stringify(Object.assign({ v: 1, quelle: 'gipfelundgasse', reise: rn.id }, o)), 'utf8').toString('base64url');
  await za.click('[data-sicht="ideen"]');
  await za.evaluate((u) => window.__appLinks.forEach((cb) => cb({ url: u })), rueck({ touren: 4, km: 38.64, hm: 2140, stunden: 14.5, fotos: 57, eintraege: 9, gipfel: ['Testgipfel', '<i>Zweiter</i>'],
    tage: [{ tag: '2027-08-15', tour: 'Klammrunde', km: 8.2, hm: 420 }, { tag: 'kaputt', tour: 'weg' }] }));
  await za.waitForSelector('[data-rueckblick-neu="ja"]');
  pruefe(await za.isVisible('#ansicht-reisen') && await za.getAttribute('[data-reise-tab="rueckblick"]', 'aria-pressed') === 'true', 'Rückblick-Link öffnet die Reise im Reiter Rückblick');
  await za.click('[data-rueckblick-neu="ja"]');
  const uw = await za.textContent('.unterwegs');
  pruefe(uw.includes('4 Touren') && uw.includes('38,6 km') && uw.includes('2.140 Hm') && uw.includes('57 Fotos') && uw.includes('Testgipfel') && uw.includes('<i>Zweiter</i>') &&
    await za.locator('.unterwegs i').count() === 0 && await za.locator('.unterwegs-tage li').count() === 1 && uw.includes('Klammrunde'), 'Rückblick aus Gipfel & Gasse übernommen und angezeigt');
  await za.evaluate((u) => window.__appLinks.forEach((cb) => cb({ url: u })), rueck({ touren: 5, km: 45 }));
  await za.click('[data-rueckblick-neu="ja"]');
  const uw2 = await za.textContent('.unterwegs');
  pruefe(uw2.includes('5 Touren') && uw2.includes('45 km') && !uw2.includes('Testgipfel') && !uw2.includes('57 Fotos'), 'Neue Meldung ersetzt den alten Stand');
  await za.close();
  const zb = await neueSeite({ viewport: { width: 1280, height: 900 } });
  zb.on('pageerror', (e) => fehler.push(e.message));
  await zb.goto(datei + '#einfall-' + einfall);
  await zb.waitForSelector('.einfall-frage');
  pruefe(await zb.isVisible('#ansicht-merkliste') && !(await zb.evaluate(() => location.hash)), 'Einfall im Browser über den Anker, Anker danach weg');
  await zb.click('[data-einfall-neu="nein"]');
  pruefe(!(await zb.textContent('#einfaelle')).includes('Testklamm'), 'Einfall abgelehnt: nichts gemerkt');
  await zb.close();

  pruefe(fehler.length === 0, 'keine Fehler in der Konsole' + (fehler.length ? ': ' + fehler.join(' | ') : ''));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

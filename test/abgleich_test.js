// Klicktest des Abgleichs mit nachgebildetem Supabase (veröffentlichte Fassung, angemeldet):
// – nachgeladen wird nach der Eingangszeit des Servers (eingegangen), mit zwei Minuten Vorlauf,
// – eine vom Server abgelehnte Änderung hält die folgenden nicht auf und wird angezeigt,
// – bei gestörtem Server bleibt die Änderung in der Warteschlange,
// – geladen wird in Seiten (Max Rows), ein Rückblick-Link wartet auf das Laden, ein voller Speicher wird gemeldet.
// Aufruf: node build.js && node test/abgleich_test.js
'use strict';
const path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('playwright-core'); } })();
const datei = 'file:///' + path.join(__dirname, '..', 'dist', 'Zenithora.html').replace(/\\/g, '/').replace(/^\//, '');
let fehlerZahl = 0;
const pruefe = (bed, text) => { console.log((bed ? 'ok  ' : 'FEHLER  ') + text); if (!bed) fehlerZahl++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', aud: 'authenticated', role: 'authenticated', exp }) + '.sig';
const sitzung = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'beispiel@example.org' } };
const einfall = (titel) => '#einfall-' + b64({ v: 1, titel, notiz: 'aus dem Test' });
const json = (r, status, body) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

(async () => {
  const b = await chromium.launch(process.env.ZT_CHROME ? { executablePath: process.env.ZT_CHROME } : {});
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const fehler = [];
  p.on('pageerror', (e) => fehler.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_|WebSocket/.test(m.text()) && fehler.push(m.text()));
  await p.addInitScript((s) => { if (!localStorage.getItem('zt:sb:auth')) localStorage.setItem('zt:sb:auth', JSON.stringify(s)); }, sitzung);
  await p.route(/tile\.|fonts\./, (r) => r.abort());
  await p.route(/supabase\.co\/realtime/, (r) => r.abort());
  await p.route(/supabase\.co\/rest\/v1\/mitglieder/, (r) => json(r, 200, [{ familie_id: 'f1', user_id: 'u1', name: 'Test' }]));
  await p.route(/supabase\.co\/rest\/v1\/inhalte/, (r) => json(r, 200, []));
  const abfragen = [];
  await p.route(/supabase\.co\/rest\/v1\/dokumente/, (r) => {
    const url = decodeURIComponent(r.request().url());
    if (/[?&]id=eq\./.test(url)) return json(r, 200, []); // Stand des Servers zu einem abgelehnten Dokument: gibt es nicht
    abfragen.push(url);
    json(r, 200, abfragen.length === 1 ? [{ pfad: 'stimmen', id: 's1', daten: { x: 1 }, geaendert: '2027-01-01T10:00:00+00:00', geloescht: false, eingegangen: '2027-01-01T12:00:00+00:00' }] : []);
  });
  const rpc = [];
  let antwort = () => [200, null];
  await p.route(/supabase\.co\/rest\/v1\/rpc\/dok_schreiben/, (r) => {
    const a = JSON.parse(r.request().postData());
    rpc.push(a.p_daten && a.p_daten.titel);
    const [st, body] = antwort(a);
    json(r, st, body || { familie_id: 'f1', pfad: a.p_pfad, id: a.p_id, daten: a.p_daten, geaendert: a.p_zeit, geloescht: false, eingegangen: new Date().toISOString() });
  });

  await p.goto(datei + einfall('Abgelehnt'));
  await p.waitForSelector('[data-einfall-neu="ja"]');
  const erste = abfragen[0] || '';
  pruefe(/order=eingegangen/.test(erste) && !/eingegangen=gt/.test(erste) && /select=.*eingegangen/.test(erste), 'erstes Laden: alles, sortiert nach Eingang (' + erste.replace(/^.*\?/, '?') + ')');
  pruefe(await p.evaluate(() => JSON.parse(localStorage.getItem('zt:sb:eingang'))) === '2027-01-01T12:00:00+00:00', 'Stand = Eingangszeit des Servers');

  // Änderung 1 lehnt der Server ab (400), Änderung 2 kommt trotzdem an
  antwort = (a) => a.p_daten.titel === 'Abgelehnt' ? [400, { code: 'P0001', message: 'abgelehnt im Test' }] : [200, null];
  await p.click('[data-einfall-neu="ja"]');
  await p.waitForFunction(() => /abgelehnt/.test(document.getElementById('meldung').textContent));
  await p.evaluate((h) => { location.hash = h; }, einfall('Angekommen'));
  await p.waitForSelector('[data-einfall-neu="ja"]');
  await p.click('[data-einfall-neu="ja"]');
  await p.waitForFunction(() => /abgeglichen/.test(document.getElementById('sync-status').textContent));
  pruefe(rpc.join(',') === 'Abgelehnt,Angekommen', 'beide Änderungen gesendet (' + rpc.join(',') + ')');
  const status = await p.textContent('#sync-status');
  pruefe(status.includes('abgeglichen') && status.includes('1 abgelehnt'), 'Anzeige: abgeglichen · 1 abgelehnt (' + status + ')');
  pruefe((await p.getAttribute('#sync-status', 'title')).includes('abgelehnt im Test'), 'Grund der Ablehnung im Tooltip');
  const liste = await p.textContent('#ansicht-merkliste');
  pruefe(liste.includes('Angekommen') && !liste.includes('Abgelehnt'), 'abgelehnter Einfall verschwindet aus der Merkliste, der andere bleibt');

  // Wieder sichtbar: nachgeladen wird ab zwei Minuten vor dem Stand
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const vorher = abfragen.length;
  await p.waitForTimeout(300);
  for (let n = 0; n < 20 && abfragen.length === vorher; n++) await p.waitForTimeout(100);
  const zweite = abfragen[abfragen.length - 1] || '';
  pruefe(/eingegangen=gt\.2027-01-01T11:58:00\.000Z/.test(zweite), 'Nachladen ab Eingang minus zwei Minuten (' + zweite.replace(/^.*\?/, '?') + ')');

  // Server gestört (503): Änderung bleibt in der Warteschlange, Anzeige sagt es
  antwort = () => [503, { message: 'Service Unavailable' }];
  await p.evaluate((h) => { location.hash = h; }, einfall('Wartet'));
  await p.waitForSelector('[data-einfall-neu="ja"]');
  await p.click('[data-einfall-neu="ja"]');
  await p.waitForFunction(() => /gestört/.test(document.getElementById('sync-status').textContent));
  pruefe((await p.textContent('#sync-status')).includes('1 warten'), 'Server gestört: Änderung wartet (' + (await p.textContent('#sync-status')) + ')');
  pruefe(await p.evaluate(() => JSON.parse(localStorage.getItem('zt:sb:ws')).length) === 1, 'Warteschlange im Gerät gespeichert');

  // Laden in Seiten: Server liefert höchstens 3 Zeilen je Abfrage (wie „Max Rows“), weiter hinter der letzten Zeile.
  // Die erste Antwort kommt erst nach 9 s; ein Rückblick-Link für eine Reise auf der letzten Seite wartet darauf.
  const q = await (await b.newContext()).newPage({ viewport: { width: 1280, height: 900 } });
  q.on('pageerror', (e) => fehler.push(e.message));
  q.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_|WebSocket/.test(m.text()) && fehler.push(m.text()));
  await q.addInitScript((s) => { if (!localStorage.getItem('zt:sb:auth')) localStorage.setItem('zt:sb:auth', JSON.stringify(s)); }, sitzung);
  await q.route(/tile\.|fonts\./, (r) => r.abort());
  await q.route(/supabase\.co\/realtime/, (r) => r.abort());
  await q.route(/supabase\.co\/rest\/v1\/mitglieder/, (r) => json(r, 200, [{ familie_id: 'f1', user_id: 'u1', name: 'Test' }]));
  await q.route(/supabase\.co\/rest\/v1\/inhalte/, (r) => json(r, 200, []));
  const ein = (n) => '2027-02-01T10:00:0' + n + '.123456+00:00';
  const zeilen = [1, 2, 2, 2, 3, 4, 5].map((t, n) => ({ pfad: 'reisen', id: 'r' + (n + 1), daten: { titel: 'Reise ' + (n + 1), von: '2027-08-0' + (n + 1) }, geaendert: ein(t), geloescht: false, eingegangen: ein(t) }));
  const seiten = [];
  let erstesMal = true;
  await q.route(/supabase\.co\/rest\/v1\/dokumente/, async (r) => {
    const url = decodeURIComponent(r.request().url());
    seiten.push(url);
    const m = /or=\(eingegangen\.gt\."([^"]+)".*pfad\.eq\."([^"]+)",id\.gt\."([^"]+)"\)\)/.exec(url);
    const nach = (z) => !m || z.eingegangen > m[1] || (z.eingegangen === m[1] && (z.pfad > m[2] || (z.pfad === m[2] && z.id > m[3])));
    if (erstesMal) { erstesMal = false; await new Promise((f) => setTimeout(f, 9000)); }
    json(r, 200, zeilen.filter(nach).slice(0, 3));
  });
  await q.goto(datei + '#rueckblick-' + b64({ v: 1, quelle: 'gipfelundgasse', reise: 'r7', touren: 2, km: 12 }));
  await q.waitForSelector('[data-rueckblick-neu="ja"]', { timeout: 20000 });
  pruefe(!/gibt es in Zenithora nicht/.test(await q.textContent('#meldung')), 'Rückblick-Link wartet auf das langsame Laden (9 s) und öffnet dann die Reise');
  const geladen = await q.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('zt:sb:dok')).reisen || {}).sort().join(','));
  pruefe(geladen === 'r1,r2,r3,r4,r5,r6,r7', 'Laden in Seiten: alle 7 Zeilen da (' + geladen + ')');
  pruefe(seiten.length === 4 && /order=eingegangen\.asc,pfad\.asc,id\.asc/.test(seiten[0]) && !/or=/.test(seiten[0]) && seiten[1].includes('id.gt."r3"'), 'Laden in Seiten: 3 + 3 + 1 + leere Seite, weiter hinter der letzten Zeile (' + seiten.length + ' Abfragen)');
  await q.click('[data-rueckblick-neu="nein"]');
  await q.evaluate((h) => { location.hash = h; }, '#rueckblick-' + b64({ v: 1, quelle: 'gipfelundgasse', reise: 'rGibtsNicht' }));
  await q.waitForFunction(() => /gibt es in Zenithora nicht/.test(document.getElementById('meldung').textContent), null, { timeout: 6000 });
  pruefe(true, 'Rückblick für eine unbekannte Reise: Meldung kurz nach dem Laden');

  // Speicher im Gerät voll: einmal melden, statt still zu verlieren
  await q.evaluate(() => { let n = 0; for (let g = 512 * 1024; g >= 1; g = Math.floor(g / 2)) { const s = 'x'.repeat(g); try { for (;;) localStorage.setItem('zt:test:voll' + n++, s); } catch (e) {} } window.__voll = n; });
  await q.evaluate((h) => { location.hash = h; }, einfall('Voll'));
  await q.waitForSelector('[data-einfall-neu="ja"]');
  await q.click('[data-einfall-neu="ja"]');
  await q.waitForFunction(() => /Speicher im Gerät ist voll/.test(document.getElementById('meldung').textContent), null, { timeout: 5000 }).catch(() => {});
  pruefe(/Speicher im Gerät ist voll/.test(await q.textContent('#meldung')), 'Speicher voll: Meldung statt stillem Verlust');
  await q.evaluate(() => { for (let n = 0; n <= window.__voll; n++) localStorage.removeItem('zt:test:voll' + n); });

  const fremd = fehler.filter((f) => !/Speicher im Gerät voll/.test(f));
  pruefe(fremd.length === 0, 'keine Fehler in der Konsole' + (fremd.length ? ': ' + fremd.join(' | ') : ''));
  await b.close();
  if (fehlerZahl) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

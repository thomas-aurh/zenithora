// Klicktest des Abgleichs mit nachgebildetem Supabase (veröffentlichte Fassung, angemeldet):
// – nachgeladen wird nach der Eingangszeit des Servers (eingegangen), mit zwei Minuten Vorlauf,
// – eine vom Server abgelehnte Änderung hält die folgenden nicht auf und wird angezeigt,
// – bei gestörtem Server bleibt die Änderung in der Warteschlange.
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

  pruefe(fehler.length === 0, 'keine Fehler in der Konsole' + (fehler.length ? ': ' + fehler.join(' | ') : ''));
  await b.close();
  if (fehlerZahl) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

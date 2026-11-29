// Klicktest der veröffentlichten Fassung (ohne Inhalte, mit Supabase): Ohne Anmeldung zeigt die App nur die
// Anmeldung, die Reiter sind verborgen, keine Fehler in der Konsole. Der Code-Versand wird nachgebildet (keine
// echte E-Mail). Aufruf: node build.js && node test/anmeldung_test.js
'use strict';
const path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('playwright-core'); } })();
const datei = 'file:///' + path.join(__dirname, '..', 'dist', 'Zenithora.html').replace(/\\/g, '/').replace(/^\//, '');
let fehlerZahl = 0;
const pruefe = (bed, text) => { console.log((bed ? 'ok  ' : 'FEHLER  ') + text); if (!bed) fehlerZahl++; };
(async () => {
  const b = await chromium.launch(process.env.ZT_CHROME ? { executablePath: process.env.ZT_CHROME } : {});
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const fehler = [];
  p.on('pageerror', (e) => fehler.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text()) && fehler.push(m.text()));
  await p.route(/tile\.|fonts\./, (r) => r.abort());
  // Supabase nachbilden: Code anfordern gelingt, Code prüfen schlägt mit „falscher Code“ fehl
  await p.route(/supabase\.co\/auth\/v1\/otp/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await p.route(/supabase\.co\/auth\/v1\/verify/, (r) => r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }) }));
  await p.goto(datei);
  await p.waitForSelector('#anmeldung:not([hidden])');
  pruefe(await p.isVisible('#anm-mail'), 'ohne Anmeldung: Feld für die E-Mail');
  pruefe(!(await p.isVisible('#ansicht-ideen')) && !(await p.isVisible('#ansicht-karte')), 'Ansichten verborgen');
  await p.fill('#anm-mail', 'beispiel@example.org');
  await p.click('form[data-anm-mail] button[type=submit]');
  await p.waitForSelector('#anm-code');
  pruefe((await p.textContent('#anmeldung')).includes('beispiel@example.org'), 'Code angefordert, Feld für den Code');
  await p.fill('#anm-code', '123456');
  await p.click('form[data-anm-code] button[type=submit]');
  await p.waitForSelector('#anmeldung .rot');
  pruefe((await p.textContent('#anmeldung .rot')).includes('Code stimmt nicht'), 'falscher Code: verständliche Meldung');
  // Link aus der Standard-E-Mail einfügen: die App schickt den Token-Hash statt eines Codes
  let gesendet = null;
  await p.unroute(/supabase\.co\/auth\/v1\/verify/);
  await p.route(/supabase\.co\/auth\/v1\/verify/, (r) => { gesendet = r.request().postDataJSON(); r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }) }); });
  await p.fill('#anm-code', ' https://beispiel.supabase.co/auth/v1/verify?token=abc123hash&type=magiclink&redirect_to=https://example.org/ ');
  await p.click('form[data-anm-code] button[type=submit]');
  await p.waitForFunction(() => document.querySelector('#anmeldung .rot'));
  await p.waitForTimeout(300);
  pruefe(gesendet && gesendet.token_hash === 'abc123hash' && gesendet.type === 'magiclink' && !gesendet.token, 'eingefügter Link: Token-Hash wird geprüft (' + JSON.stringify(gesendet) + ')');
  // gmail.com und googlemail.com sind dasselbe Postfach: Ist nur die andere Schreibweise freigeschaltet, versucht die App sie
  const angefragt = [];
  await p.unroute(/supabase\.co\/auth\/v1\/otp/);
  await p.route(/supabase\.co\/auth\/v1\/otp/, (r) => {
    const mail = r.request().postDataJSON().email; angefragt.push(mail);
    if (mail === 'beispiel@googlemail.com') return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }) });
  });
  await p.click('[data-anm-zurueck]');
  await p.fill('#anm-mail', ' Beispiel@GMail.com​ ');
  await p.click('form[data-anm-mail] button[type=submit]');
  await p.waitForSelector('#anm-code');
  pruefe((await p.textContent('#anmeldung')).includes('beispiel@googlemail.com') && angefragt.join() === 'beispiel@gmail.com,beispiel@googlemail.com',
    'gmail.com nicht freigeschaltet: googlemail.com versucht (' + angefragt.join() + ')');
  // ist keine der beiden Schreibweisen freigeschaltet, bleibt die verständliche Meldung
  angefragt.length = 0;
  await p.click('[data-anm-zurueck]');
  await p.fill('#anm-mail', 'fremd@googlemail.com');
  await p.click('form[data-anm-mail] button[type=submit]');
  await p.waitForSelector('#anmeldung .rot');
  const meldung = await p.textContent('#anmeldung .rot');
  pruefe(meldung.includes('„fremd@googlemail.com“') && meldung.includes('kein Konto') && angefragt.join() === 'fremd@googlemail.com,fremd@gmail.com',
    'beide nicht freigeschaltet: Meldung nennt die Adresse (' + meldung + ' | ' + angefragt.join() + ')');
  await p.screenshot({ path: path.join(__dirname, 'out', 'anmeldung.png') }).catch(() => {});
  pruefe(fehler.length === 0, 'keine Fehler in der Konsole' + (fehler.length ? ': ' + fehler.join(' | ') : ''));
  await b.close();
  if (fehlerZahl) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

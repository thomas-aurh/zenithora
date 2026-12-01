// Klicktest: In der Android-App führt der Link aus der Anmelde-E-Mail zurück in die App (zenithora://anmeldung).
// Capacitor wird nachgebildet: Plugins.App liefert den geöffneten Link. Supabase wird nachgebildet (keine echte E-Mail).
// Aufruf: node build.js && node test/deeplink_test.js
'use strict';
const path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch (e) { return require('playwright-core'); } })();
const datei = 'file:///' + path.join(__dirname, '..', 'dist', 'Zenithora.html').replace(/\\/g, '/').replace(/^\//, '');
let fehlerZahl = 0;
const pruefe = (bed, text) => { console.log((bed ? 'ok  ' : 'FEHLER  ') + text); if (!bed) fehlerZahl++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.sig';
(async () => {
  const b = await chromium.launch(process.env.ZT_CHROME ? { executablePath: process.env.ZT_CHROME } : {});
  const p = await b.newPage({ viewport: { width: 400, height: 800 } });
  const fehler = [];
  p.on('pageerror', (e) => fehler.push(e.message));
  await p.addInitScript(() => {
    window.Capacitor = { isNativePlatform: () => true, Plugins: { App: {
      // wie Capacitor: alle Empfänger bekommen den Link (Anmeldung und Übergabe aus Gipfel & Gasse)
      addListener: (name, cb) => {
        if (name === 'appUrlOpen') { (window.__linkEmpfaenger = window.__linkEmpfaenger || []).push(cb); window.__linkOeffnen = (e) => window.__linkEmpfaenger.forEach((f) => f(e)); }
        return Promise.resolve({ remove() {} });
      },
      getLaunchUrl: () => Promise.resolve(null)
    } } };
  });
  await p.route(/tile\.|fonts\./, (r) => r.abort());
  let otpUrl = '';
  await p.route(/supabase\.co\/auth\/v1\/otp/, (r) => { otpUrl = r.request().url(); r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
  let auth = '';
  await p.route(/supabase\.co\/auth\/v1\/user/, (r) => { auth = r.request().headers().authorization || ''; r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: 401, msg: 'invalid JWT' }) }); });
  await p.goto(datei);
  await p.waitForSelector('#anm-mail');
  await p.fill('#anm-mail', 'beispiel@example.org');
  await p.click('form[data-anm-mail] button[type=submit]');
  await p.waitForSelector('#anm-code');
  pruefe(/[?&]redirect_to=zenithora%3A%2F%2Fanmeldung/.test(otpUrl), 'App fordert den Link mit Rücksprung in die App an (' + otpUrl.replace(/^.*\?/, '?') + ')');
  pruefe((await p.textContent('#anmeldung')).includes('Link'), 'Hinweis auf den Link');
  // Link geöffnet: die App übernimmt die Sitzung aus dem Link (hier lehnt der nachgebildete Server sie ab)
  await p.evaluate((t) => window.__linkOeffnen({ url: 'zenithora://anmeldung#access_token=' + t + '&expires_in=3600&refresh_token=r1&token_type=bearer&type=magiclink' }), jwt);
  await p.waitForSelector('#anmeldung .rot');
  pruefe(auth === 'Bearer ' + jwt, 'Sitzung aus dem Link wird geprüft');
  pruefe((await p.textContent('#anmeldung .rot')).length > 0, 'abgelehnte Sitzung: Meldung');
  // abgelaufener Link: Fehler aus dem Link wird verständlich angezeigt
  await p.evaluate(() => window.__linkOeffnen({ url: 'zenithora://anmeldung#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired' }));
  await p.waitForFunction(() => /abgelaufen/.test((document.querySelector('#anmeldung .rot') || {}).textContent || ''));
  pruefe(true, 'abgelaufener Link: Meldung „abgelaufen“');
  // fremde Links ignoriert die App
  await p.evaluate(() => window.__linkOeffnen({ url: 'https://example.org/#access_token=x&refresh_token=y' }));
  pruefe(fehler.length === 0, 'keine Fehler in der Konsole' + (fehler.length ? ': ' + fehler.join(' | ') : ''));
  await b.close();
  if (fehlerZahl) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

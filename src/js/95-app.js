/* App mit Supabase: Anmeldung per E-Mail-Code, Konto unter „Familie“, Start. Nur aktiv, wenn die Seite nicht auf
   claude.ai läuft und src/daten/dienst.json gesetzt ist; sonst bleibt alles wie bisher (Browser-Speicher). */
var anm = { schritt: 'mail', mail: '', laeuft: false, fehler: '' };
try { anm.mail = localStorage.getItem('zt:anmeldung:mail') || ''; } catch (e) {}

function anmeldungHtml() {
  if (SB.sitzung) {
    return '<h2>Einen Moment</h2><p class="hinweis">' + (SB.fehler ? esc(SB.fehler.message || 'Der Server antwortet nicht.') + ' Ohne Netz zeigt Zenithora die letzte Kopie, sobald einmal geladen wurde.'
      : 'Eure Daten werden geladen …') + '</p>' + (SB.fehler ? '<p><button type="button" data-abmelden="1">Abmelden</button></p>' : '');
  }
  var kopf = '<div class="anmeldung-kopf"><h2>Anmelden</h2><p class="hinweis">Zenithora zeigt eure Ideen, Reisen und Listen nach der Anmeldung. ' +
    'Angemeldet bleibt ihr auf diesem Gerät, bis ihr euch abmeldet.</p></div>';
  if (anm.schritt === 'code') {
    return kopf + '<form class="felder" data-anm-code="1"><p>Wir haben eine E-Mail an <b>' + esc(anm.mail) + '</b> geschickt. ' +
      'Darin steht ein Code oder ein Link.</p>' +
      '<label for="anm-code">Code oder Link aus der E-Mail</label><input id="anm-code" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" required>' +
      (IN_APP ? '<p class="hinweis klein">Tippe auf den Link in der E-Mail, dann öffnet sich Zenithora wieder und du bist angemeldet. ' +
        'Klappt das nicht: lange auf den Link drücken, „Link kopieren“ wählen und hier einfügen.</p>'
        : '<p class="hinweis klein">Beim Link: lange darauf drücken (am PC Rechtsklick), „Link kopieren“ wählen und hier einfügen.</p>') +
      '<div class="knoepfe"><button type="submit" class="haupt"' + (anm.laeuft ? ' disabled' : '') + '>Anmelden</button>' +
      '<button type="button" class="leise-knopf" data-anm-zurueck="1">Andere E-Mail</button></div>' +
      (anm.fehler ? '<p class="rot">' + esc(anm.fehler) + '</p>' : '') + '</form>';
  }
  return kopf + '<form class="felder" data-anm-mail="1"><label for="anm-mail">E-Mail</label>' +
    '<input id="anm-mail" type="email" autocomplete="email" required value="' + esc(anm.mail) + '">' +
    '<div class="knoepfe"><button type="submit" class="haupt"' + (anm.laeuft ? ' disabled' : '') + '>Code schicken</button></div>' +
    (anm.fehler ? '<p class="rot">' + esc(anm.fehler) + '</p>' : '') +
    '<p class="hinweis klein">Nur für eingeladene Familienmitglieder. Ein Konto legt die Person an, die Zenithora betreut.</p></form>';
}
// Anmeldung statt der Ansichten, solange niemand angemeldet ist (oder die Inhalte noch nie geladen wurden)
function anmeldungNoetig() { return S.art === 'supabase' && (!SB.sitzung || (!INHALTE_DA && !SB.geladen)); }
var renderApp = render;
render = function () {
  var noetig = anmeldungNoetig();
  $('anmeldung').hidden = !noetig;
  document.body.classList.toggle('ohne-anmeldung', noetig);
  if (noetig) {
    SICHTEN.forEach(function (s) { $('ansicht-' + s).hidden = true; });
    if (!tippt()) $('anmeldung').innerHTML = anmeldungHtml();
    sbStatus();
    return;
  }
  renderApp();
  sbStatus();
};
function anmFehler(e) {
  var m = (e && (e.message || e.error_description)) || '';
  if (/rate|too many|security purposes/i.test(m)) return 'Zu viele Versuche. Bitte ein paar Minuten warten.';
  if (/signups not allowed|not found|user/i.test(m) && anm.schritt === 'mail') {
    return 'Für „' + anm.mail + '“ gibt es kein Konto. Bitte die Adresse auf Tippfehler prüfen; ein Konto legt an, wer Zenithora betreut.';
  }
  if (/expired|invalid|token/i.test(m)) return 'Der Code stimmt nicht oder ist abgelaufen.';
  if (/fetch|network/i.test(m)) return 'Keine Verbindung. Für die Anmeldung braucht es Netz.';
  return 'Das hat nicht geklappt: ' + m;
}
// Eingabe aus der E-Mail: sechsstelliger Code oder der kopierte Anmeldelink (…/auth/v1/verify?token=…&type=magiclink).
// Die Standard-E-Mail von Supabase enthält nur den Link; der Parameter token ist dort der Token-Hash.
function anmPruefung(eingabe, mail) {
  var t = String(eingabe || '').trim();
  var hash = /[?&#]token=([^&#\s]+)/.exec(t);
  if (hash) {
    var typ = /[?&#]type=([a-z_]+)/.exec(t);
    return { token_hash: decodeURIComponent(hash[1]), type: typ && typ[1] === 'magiclink' ? 'magiclink' : 'email' };
  }
  return { email: mail, token: t.replace(/\s/g, ''), type: 'email' };
}
// gmail.com und googlemail.com sind dasselbe Postfach, für Supabase aber zwei Adressen: die andere Schreibweise
function anmAndereSchreibweise(mail) {
  var m = /^(.+)@(gmail|googlemail)\.com$/.exec(mail);
  return m ? m[1] + '@' + (m[2] === 'gmail' ? 'googlemail' : 'gmail') + '.com' : null;
}
function anmUnbekannt(e) { return /signups not allowed|not found/i.test((e && (e.message || e.error_description)) || ''); }
// Android-App: der Link aus der E-Mail führt über zenithora://anmeldung zurück in die App (Intent-Filter im
// AndroidManifest; die Adresse steht in Supabase unter den erlaubten Weiterleitungen). Web: zurück auf die Seite.
var CAP = window.Capacitor;
var IN_APP = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
var APP_RUECKSPRUNG = 'zenithora://anmeldung';
function anmCodeAnfordern(mail) {
  var opt = { shouldCreateUser: false };
  if (IN_APP) opt.emailRedirectTo = APP_RUECKSPRUNG;
  return SB.client.auth.signInWithOtp({ email: mail, options: opt });
}
// Link in der App geöffnet: zenithora://anmeldung#access_token=…&refresh_token=… (oder #error=…)
function anmLinkOeffnen(url) {
  if (!url || String(url).indexOf(APP_RUECKSPRUNG) !== 0) return;
  document.activeElement && document.activeElement.blur && document.activeElement.blur();
  var q = new URLSearchParams(String(url).split(/[#?]/).slice(1).join('&'));
  var fehler = q.get('error_description') || q.get('error');
  if (fehler) { anm.fehler = anmFehler({ message: fehler }); render(); return; }
  var at = q.get('access_token'), rt = q.get('refresh_token');
  if (!at || !rt) return;
  anm.laeuft = true; anm.fehler = ''; render();
  SB.client.auth.setSession({ access_token: at, refresh_token: rt }).then(function (r) {
    anm.laeuft = false;
    if (r.error) { anm.fehler = anmFehler(r.error); render(); return; }
    anm.schritt = 'mail';
    if (r.data && r.data.session && !SB.sitzung) sbAngemeldet(r.data.session); else render();
  });
}
function anmLinksAbonnieren() {
  var app = CAP && ((CAP.Plugins && CAP.Plugins.App) || (CAP.registerPlugin && CAP.registerPlugin('App')));
  if (!IN_APP || !app) return;
  app.addListener('appUrlOpen', function (e) { anmLinkOeffnen(e && e.url); });
  if (app.getLaunchUrl) app.getLaunchUrl().then(function (r) { if (r && r.url) anmLinkOeffnen(r.url); }, function () {});
}
SENDEN.push(function (form) {
  if (form.dataset.anmMail) {
    anm.mail = $('anm-mail').value.replace(/[\s​-‍⁠﻿]/g, '').toLowerCase(); anm.laeuft = true; anm.fehler = '';
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    render();
    var andere = anmAndereSchreibweise(anm.mail);
    anmCodeAnfordern(anm.mail).then(function (r) {
      if (!r.error || !andere || !anmUnbekannt(r.error)) return r;
      // nur wenn die andere Schreibweise klappt, gilt sie; sonst bleibt die Meldung zur eingegebenen Adresse
      return anmCodeAnfordern(andere).then(function (r2) { if (!r2.error) anm.mail = andere; return r2.error && anmUnbekannt(r2.error) ? r : r2; });
    }).then(function (r) {
      anm.laeuft = false;
      if (r.error) anm.fehler = anmFehler(r.error); else anm.schritt = 'code';
      try { localStorage.setItem('zt:anmeldung:mail', anm.mail); } catch (e) {}
      render(); var c = $('anm-code'); if (c) c.focus();
    });
    return true;
  }
  if (form.dataset.anmCode) {
    var pruefung = anmPruefung($('anm-code').value, anm.mail); anm.laeuft = true; anm.fehler = '';
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    render();
    SB.client.auth.verifyOtp(pruefung).then(function (r) {
      anm.laeuft = false;
      if (r.error) { anm.fehler = anmFehler(r.error); render(); return; }
      anm.schritt = 'mail';
      if (r.data && r.data.session) sbAngemeldet(r.data.session);
    });
    return true;
  }
  return false;
});
KLICK.push(function (t) {
  if (t.dataset.anmZurueck) { anm.schritt = 'mail'; anm.fehler = ''; render(); return true; }
  if (t.dataset.abmelden) {
    var ws = SB.ws.length;
    if (ws && !t.dataset.sicher) { melde(ws + ' Änderung' + (ws > 1 ? 'en sind' : ' ist') + ' noch nicht gesendet. Mit Netz kurz warten, dann abmelden.'); return true; }
    SB.client.auth.signOut().then(function () { sbVergessen(true); render(); }, function () { sbVergessen(true); render(); });
    return true;
  }
  return false;
});
// Konto unter „Familie“
var familieAnsicht = ANSICHT.familie;
ANSICHT.familie = function () {
  familieAnsicht();
  if (S.art !== 'supabase' || !SB.sitzung) return;
  var namen = Object.keys(S.namen).map(function (k) { return esc(S.namen[k]) + (k === S.ich ? ' (du)' : ''); });
  $('ansicht-familie').insertAdjacentHTML('beforeend', '<h2>Konto</h2><div class="konto">' +
    '<p>Angemeldet als <b>' + esc(SB.sitzung.user.email || '') + '</b>' + (namen.length ? ' · Familie: ' + namen.join(', ') : '') + '</p>' +
    '<p class="hinweis">Ideen und Grundprofil kommen aus der gemeinsamen Datenbank' + (SB.stand ? ', zuletzt abgeglichen ' + datumLang(String(SB.stand).slice(0, 10)) : '') + '. ' +
    'Weitere Personen lädt ein, wer Zenithora betreut.</p>' +
    '<button type="button" data-abmelden="1">Abmelden</button></div>');
};
// Web-App (GitHub Pages): Service Worker, damit sie installierbar ist und ohne Netz startet. Nicht in der Android-App
// (Capacitor liefert die Seite aus dem Gerät) und nicht in einer lokal geöffneten Datei.
if (location.protocol === 'https:' && 'serviceWorker' in navigator && !window.Capacitor && !window.claude) {
  navigator.serviceWorker.register('sw.js').catch(function () {});
}
if (sbBereit()) {
  // vom Browser-Speicher auf Supabase umschalten und die Abos neu anlegen (90-start.js hat sie für „lokal“ angelegt)
  STIMMEN = {}; EINFAELLE = {}; VORSCHLAEGE = {}; REISEN = {}; LISTEN = null; PROFIL_EIGEN = null;
  sbStart();
  if (aboReise) { aboReise(); aboReise = null; aboReiseId = null; }
  abonniereGrund();
  abonniereReise();
  anmLinksAbonnieren();
  render();
}

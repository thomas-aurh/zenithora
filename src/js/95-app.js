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
    return kopf + '<form class="felder" data-anm-code="1"><p>Wir haben einen Code an <b>' + esc(anm.mail) + '</b> geschickt.</p>' +
      '<label for="anm-code">Code aus der E-Mail</label><input id="anm-code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required>' +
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
  if (/signups not allowed|not found|user/i.test(m) && anm.schritt === 'mail') return 'Diese E-Mail ist nicht freigeschaltet.';
  if (/expired|invalid|token/i.test(m)) return 'Der Code stimmt nicht oder ist abgelaufen.';
  if (/fetch|network/i.test(m)) return 'Keine Verbindung. Für die Anmeldung braucht es Netz.';
  return 'Das hat nicht geklappt: ' + m;
}
SENDEN.push(function (form) {
  if (form.dataset.anmMail) {
    anm.mail = $('anm-mail').value.trim().toLowerCase(); anm.laeuft = true; anm.fehler = '';
    try { localStorage.setItem('zt:anmeldung:mail', anm.mail); } catch (e) {}
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    render();
    SB.client.auth.signInWithOtp({ email: anm.mail, options: { shouldCreateUser: false } }).then(function (r) {
      anm.laeuft = false;
      if (r.error) anm.fehler = anmFehler(r.error); else anm.schritt = 'code';
      render(); var c = $('anm-code'); if (c) c.focus();
    });
    return true;
  }
  if (form.dataset.anmCode) {
    var code = $('anm-code').value.replace(/\s/g, ''); anm.laeuft = true; anm.fehler = '';
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    render();
    SB.client.auth.verifyOtp({ email: anm.mail, token: code, type: 'email' }).then(function (r) {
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
  render();
}

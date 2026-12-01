/* Zusammenspiel mit Gipfel & Gasse:
   – Reise übergeben: Ort der Idee und Unterkunft als Reiseziele-Liste, Reisezeitraum fürs Reisetagebuch (#reise-…).
   – Merkliste als Reiseziele (#ziele-…).
   – Einfall aus Gipfel & Gasse empfangen: zenithora://einfall/<nutzlast> in der App, #einfall-<nutzlast> im Browser.
   Nutzlast: JSON als base64url, v = 1 (gleiches Format in beiden Repos). */
function b64urlKodieren(o) {
  var b = new TextEncoder().encode(JSON.stringify(o)), s = '';
  for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlLesen(t) {
  if (!/^[A-Za-z0-9_-]{1,8000}$/.test(String(t || ''))) return null;
  try {
    var s = atob(t.replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(b));
  } catch (e) { return null; }
}
function kurz(t, n) { return String(t == null ? '' : t).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); }
function httpsOderLeer(l) { return /^https:\/\/[^\s]{1,290}$/.test(l || '') ? l : ''; }
function zielAusIdee(i) {
  var z = { name: kurz(i.titel, 120), lat: i.koord[0], lon: i.koord[1], notiz: kurz(i.region + (LAND[i.land] ? ', ' + LAND[i.land] : ''), 400) };
  var q = (i.quellen || [])[0]; if (q && httpsOderLeer(q.url)) z.link = q.url;
  return z;
}

/* ---------- Reise übergeben ---------- */
function reiseNutzlast(id, r) {
  var i = r.ideeId && IDEE[r.ideeId], u = r.unterkunft || {};
  var n = { v: 1, quelle: 'zenithora', id: id, titel: kurz(r.titel, 120), ziele: i && i.koord ? [zielAusIdee(i)] : [] };
  if (r.von) n.von = r.von;
  if (r.bis) n.bis = r.bis;
  if (u.name || u.adresse) n.unterkunft = { name: kurz(u.name, 120), adresse: kurz(u.adresse, 200) };
  return n;
}
function blockGugReise(id, r) {
  var n = reiseNutzlast(id, r);
  if (!n.ziele.length && !n.unterkunft) return '';
  return '<div class="vor-ort gug-reise"><div><b>Reise an Gipfel &amp; Gasse übergeben</b><p class="hinweis">Legt dort eine Reiseziele-Liste „' + esc(n.titel) + '“ mit dem Ziel' +
    (n.unterkunft ? ' und der Unterkunft' : '') + ' an und' + (r.von ? ' im Reisetagebuch die Reise vom ' + datumLang(r.von) + (r.bis ? ' bis ' + datumLang(r.bis) : '') : ' eine Reise im Reisetagebuch') +
    '. Gipfel &amp; Gasse fragt vorher; nochmal übergeben aktualisiert die Liste statt sie doppelt anzulegen.</p></div>' +
    '<button type="button" class="knopf-haupt gug" data-gug-reise="1">An Gipfel &amp; Gasse</button></div>';
}

/* ---------- Merkliste als Reiseziele ---------- */
function merklisteZiele() {
  return IDEEN.filter(function (i) { var b = bilanz(i.id); return i.koord && (b.dafuer.length || b.sterne.length); }).slice(0, 40).map(zielAusIdee);
}

/* ---------- Einfall aus Gipfel & Gasse ---------- */
function einfallPruefen(n) {
  if (!n || n.v !== 1 || typeof n.titel !== 'string' || !n.titel.trim()) return null;
  var lat = Number(n.lat), lon = Number(n.lon), e = { titel: kurz(n.titel, 80), notiz: kurz(n.notiz, 400), link: httpsOderLeer(n.link) };
  if (isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)) e.koord = [Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5];
  return e;
}
function einfallAusLink(text) {
  var m = /^(?:zenithora:\/\/einfall\/|#einfall-)([A-Za-z0-9_-]{1,8000})$/.exec(String(text || ''));
  if (!m) return false;
  var e = einfallPruefen(b64urlLesen(m[1]));
  if (!e) { melde('Der Link enthält keinen lesbaren Einfall.'); return true; }
  zustand.einfallNeu = e; zustand.sicht = 'merkliste'; render(); window.scrollTo(0, 0);
  return true;
}
function einfallFrage() {
  var e = zustand.einfallNeu; if (!e) return '';
  return '<div class="frage einfall-frage"><span>Einfall aus Gipfel &amp; Gasse merken: <b>' + esc(e.titel) + '</b>' + (e.notiz ? ' <span class="leise">' + esc(e.notiz) + '</span>' : '') + '</span>' +
    '<button type="button" class="knopf-haupt" data-einfall-neu="ja"' + (S.schreiben ? '' : ' disabled') + '>Ja, merken</button> <button type="button" data-einfall-neu="nein">Nein</button></div>';
}
var merklisteGrund = ANSICHT.merkliste;
ANSICHT.merkliste = function () {
  merklisteGrund();
  $('einfall-frage').innerHTML = einfallFrage();
  var z = merklisteZiele();
  $('merk-gug').innerHTML = z.length ? '<button type="button" class="knopf-link gug" data-gug-ziele="1">Merkliste an Gipfel &amp; Gasse (' + z.length + (z.length === 1 ? ' Ziel' : ' Ziele') + ')</button>' +
    '<span class="hinweis"> Legt dort eine Reiseziele-Liste „Zenithora – Merkliste“ an; mit ⭐ auf der Karte.</span>' : '';
};

KLICK.push(function (t) {
  if (t.dataset.gugReise) {
    var r = REISEN[zustand.reise]; if (!r) return true;
    gugAppOeffnen(GUG + '#reise-' + b64urlKodieren(reiseNutzlast(zustand.reise, r)), true);
    return true;
  }
  if (t.dataset.gugZiele) {
    gugAppOeffnen(GUG + '#ziele-' + b64urlKodieren({ v: 1, quelle: 'zenithora', id: 'merkliste', liste: 'Zenithora – Merkliste', ziele: merklisteZiele() }), true);
    return true;
  }
  if (t.dataset.einfallNeu) {
    var e = zustand.einfallNeu; zustand.einfallNeu = null;
    if (t.dataset.einfallNeu === 'ja' && e && S.schreiben) {
      setze('einfaelle', neueId('e'), Object.assign({}, e, { am: new Date().toISOString(), von: S.ich, quelle: 'gipfelundgasse' }));
      melde('Gemerkt: ' + e.titel + '.');
    }
    render(); return true;
  }
  return false;
});

// Empfang: im Browser über den Anker, in der App über den geöffneten Link (Plugin App)
function einfallAnker() {
  if (!/^#einfall-/.test(location.hash)) return;
  var h = location.hash;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  einfallAusLink(h);
}
window.addEventListener('hashchange', einfallAnker);
einfallAnker();
(function () {
  var app = CAP && ((CAP.Plugins && CAP.Plugins.App) || (CAP.registerPlugin && CAP.registerPlugin('App')));
  if (!IN_APP || !app) return;
  app.addListener('appUrlOpen', function (e) { einfallAusLink(e && e.url); });
  if (app.getLaunchUrl) app.getLaunchUrl().then(function (r) { if (r && r.url) einfallAusLink(r.url); }, function () {});
})();

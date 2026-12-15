/* Reise-Alltag: Countdown, Unterkunft, Ablauf mit Uhrzeiten, Wetterbericht, Notrufnummern, Suche über die Ideen und
   Sicherung aller eigenen Daten als Datei. Ablauf ist eine Liste wie To-dos (reisen/<id>/listen/ablauf, items). */

/* ---------- Countdown ---------- */
function countdown(r) {
  if (!r || !r.von) return '';
  var h = heuteIso(), d = tageZwischen(h, r.von);
  if (d > 1) return 'noch ' + d + ' Tage';
  if (d === 1) return 'morgen geht es los';
  if (d === 0) return 'heute geht es los';
  if (r.bis && h <= r.bis) return 'Tag ' + (1 - d) + ' von ' + (tageZwischen(r.von, r.bis) + 1);
  return '';
}

/* ---------- Unterkunft (im Kopf der Reise) ---------- */
function osmSuche(text) { return 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(text); }
function blockUnterkunft(r) {
  var u = r.unterkunft || {}, dis = S.schreiben ? '' : ' disabled', w = function (k) { return esc(u[k] || ''); };
  var tel = String(u.telefon || '').replace(/[^\d+]/g, '');
  return '<form class="felder unterkunft" data-reise-kopf="1"><h3>Unterkunft</h3>' +
    '<div class="zwei"><div><label for="u-name">Name</label><input id="u-name" maxlength="100" placeholder="z. B. Ferienwohnung am See" value="' + w('name') + '"' + dis + '></div>' +
    '<div><label for="u-telefon">Telefon</label><input id="u-telefon" type="tel" maxlength="40" value="' + w('telefon') + '"' + dis + '></div></div>' +
    '<label for="u-adresse">Adresse</label><input id="u-adresse" maxlength="200" value="' + w('adresse') + '"' + dis + '>' +
    '<div class="zwei"><div><label for="u-ein">Ankunft ab (Check-in)</label><input id="u-ein" type="time" value="' + w('checkin') + '"' + dis + '></div>' +
    '<div><label for="u-aus">Abreise bis (Check-out)</label><input id="u-aus" type="time" value="' + w('checkout') + '"' + dis + '></div></div>' +
    (u.adresse || tel ? '<p class="leise">' + [u.adresse ? '<a href="' + osmSuche(u.adresse) + '" target="_blank" rel="noopener">Adresse auf der Karte</a>' : '',
      tel ? '<a href="tel:' + esc(tel) + '">Anrufen</a>' : ''].filter(Boolean).join(' · ') + '</p>' : '') +
    '</form>';
}
var U_FELD = { 'u-name': 'name', 'u-telefon': 'telefon', 'u-adresse': 'adresse', 'u-ein': 'checkin', 'u-aus': 'checkout' };

/* ---------- Ablauf: Termine mit Uhrzeit (Abfahrt, Zug, Flug, Check-in, Führung) ---------- */
function ablaufSortiert() {
  return items('ablauf').sort(function (a, b) { return (String(a.tag || '9') + (a.zeit || '99')).localeCompare(String(b.tag || '9') + (b.zeit || '99')); });
}
// Link an einem Termin: eine Tour aus Gipfel & Gasse öffnet dort die App (96-gug-app.js), sonst ein normaler Link
function ablaufLink(l) {
  if (!/^https:\/\/[^\s]{1,290}$/.test(l || '')) return '';
  var gug = l.indexOf(GUG) === 0;
  return ' <a class="knopf-link' + (gug ? ' gug' : '') + ' klein" href="' + esc(l) + '" target="_blank" rel="noopener">' + (gug ? (l.indexOf('#tour-') > 0 ? 'Tour in Gipfel &amp; Gasse' : 'In Gipfel &amp; Gasse') : 'Link') + '</a>';
}
function tabAblauf(id, r) {
  var a = ablaufSortiert(), tage = [];
  a.forEach(function (x) { if (tage.indexOf(x.tag || '') < 0) tage.push(x.tag || ''); });
  var liste = tage.map(function (tag) {
    return '<h3>' + (tag ? wochentag(tag) + ' ' + datumLang(tag) : 'Ohne Tag') + '</h3><ul class="haken ablauf">' + a.filter(function (x) { return (x.tag || '') === tag; }).map(function (x) {
      return '<li><span class="zahl ablauf-zeit">' + esc(x.zeit || '–') + '</span><span class="ablauf-was"><b>' + esc(x.was) + '</b>' + (x.wo ? ' <span class="leise">' + esc(x.wo) + '</span>' : '') + ablaufLink(x.link) + '</span>' +
        (S.schreiben ? '<button type="button" class="weg" data-weg="ablauf" data-item="' + esc(x.id) + '" aria-label="Entfernen">×</button>' : '') + '</li>';
    }).join('') + '</ul>';
  }).join('');
  return '<p class="hinweis">Feste Zeiten der Reise: Abfahrt, Zug oder Flug, Check-in, gebuchte Führungen. Sie stehen nach Tag sortiert hier und kommen mit „In den Kalender“ als Termin mit Uhrzeit mit.</p>' +
    (liste || '<div class="leer">Noch keine Termine. Zum Beispiel: Abfahrt zu Hause 7:30, Check-in ab 15 Uhr.</div>') +
    (S.schreiben ? '<form class="felder neu-ablauf" data-neu="ablauf"><div class="zwei">' +
      '<div><label for="a-tag">Tag</label><input id="a-tag" type="date" value="' + esc(r.von || '') + '"></div>' +
      '<div><label for="a-zeit">Uhrzeit</label><input id="a-zeit" type="time"></div></div>' +
      '<label for="a-was">Was</label><input id="a-was" maxlength="120" required placeholder="z. B. Abfahrt zu Hause, Zug nach Ljubljana">' +
      '<label for="a-wo">Wo oder Nummer (optional)</label><input id="a-wo" maxlength="120" placeholder="z. B. Gleis 11, Platz 45">' +
      '<label for="a-link">Link (optional, z. B. eine Tour aus Gipfel &amp; Gasse: auf der Web-Seite bei der Tour „🔗 Link“)</label><input id="a-link" type="url" maxlength="300" placeholder="https://">' +
      '<button type="submit" class="haupt">Termin hinzufügen</button></form>' : '');
}

/* ---------- Wetterbericht (Open-Meteo, 16 Tage voraus) ---------- */
var WETTER = {};
var WMO = [[0, '☀️', 'sonnig'], [1, '🌤️', 'überwiegend sonnig'], [2, '⛅', 'teils bewölkt'], [3, '☁️', 'bedeckt'], [45, '🌫️', 'Nebel'], [48, '🌫️', 'Nebel mit Reif'],
  [51, '🌦️', 'leichter Niesel'], [53, '🌦️', 'Niesel'], [55, '🌧️', 'starker Niesel'], [56, '🌧️', 'gefrierender Niesel'], [57, '🌧️', 'gefrierender Niesel'],
  [61, '🌦️', 'leichter Regen'], [63, '🌧️', 'Regen'], [65, '🌧️', 'starker Regen'], [66, '🌧️', 'gefrierender Regen'], [67, '🌧️', 'gefrierender Regen'],
  [71, '🌨️', 'leichter Schnee'], [73, '🌨️', 'Schnee'], [75, '❄️', 'starker Schnee'], [77, '🌨️', 'Schneegriesel'],
  [80, '🌦️', 'Regenschauer'], [81, '🌧️', 'Regenschauer'], [82, '🌧️', 'heftige Schauer'], [85, '🌨️', 'Schneeschauer'], [86, '🌨️', 'Schneeschauer'],
  [95, '⛈️', 'Gewitter'], [96, '⛈️', 'Gewitter mit Hagel'], [99, '⛈️', 'Gewitter mit Hagel']];
function wmo(c) { for (var n = 0; n < WMO.length; n++) if (WMO[n][0] === c) return WMO[n]; return [c, '·', 'Wetter']; }
function wetterOrt(r) { var i = r.ideeId && IDEE[r.ideeId]; return i && i.koord ? i.koord : null; }
// Antwort von Open-Meteo in Tage umrechnen (rein, auch für Tests)
function wetterTage(j) {
  var d = j && j.daily; if (!d || !d.time) return [];
  return d.time.map(function (t, n) {
    return { tag: t, code: d.weather_code[n], max: d.temperature_2m_max[n], min: d.temperature_2m_min[n], regen: d.precipitation_probability_max ? d.precipitation_probability_max[n] : null };
  });
}
function wetterLaden(schluessel, k) {
  WETTER[schluessel] = { laedt: true };
  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + k[0] + '&longitude=' + k[1] +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16';
  fetch(url).then(function (a) { if (!a.ok) throw new Error('HTTP ' + a.status); return a.json(); })
    .then(function (j) { WETTER[schluessel] = { tage: wetterTage(j), am: new Date().toISOString() }; },
      function () { WETTER[schluessel] = { fehler: true }; })
    .then(function () { if (zustand.sicht === 'reisen') render(); });
}
function blockWetter(r) {
  var k = wetterOrt(r); if (!k || !r.von) return '';
  var h = heuteIso(), ende = r.bis || r.von;
  if (ende < h) return '';
  var kopf = '<h3>Wetterbericht</h3>';
  var ab = plusTage(r.von, -15);
  if (ab > h) return kopf + '<p class="hinweis">Kommt ab ' + wochentag(ab) + ' ' + datumLang(ab) + ': Vorhersagen reichen 16 Tage voraus. Bis dahin zeigt die Idee das Klima der Reisezeit.</p>';
  if (window.claude) return kopf + '<p class="hinweis">Auf claude.ai gibt es keinen Wetterbericht. In der Web-App oder auf dem Handy erscheint er hier.</p>';
  var schluessel = k.join(',') + '|' + h, w = WETTER[schluessel];
  if (!w) { wetterLaden(schluessel, k); w = WETTER[schluessel]; }
  if (w.laedt) return kopf + '<p class="leise">Lade Wetterbericht …</p>';
  if (w.fehler) return kopf + '<p class="hinweis">Kein Wetterbericht: ' + (navigator.onLine === false ? 'ohne Netz.' : 'der Wetterdienst antwortet nicht.') +
    ' <button type="button" class="link" data-wetter-neu="' + esc(schluessel) + '">Noch einmal</button></p>';
  var tage = w.tage.filter(function (t) { return t.tag >= r.von && t.tag <= ende && t.tag >= h; });
  if (!tage.length) return '';
  return kopf + '<ul class="wetter">' + tage.map(function (t) {
    var s = wmo(t.code);
    return '<li><span class="zahl wetter-tag">' + wochentag(t.tag) + ' ' + datum(t.tag) + '</span><span class="wetter-symbol" aria-hidden="true">' + s[1] + '</span>' +
      '<span class="wetter-text">' + esc(s[2]) + '</span><span class="zahl wetter-temp">' + Math.round(t.max) + '° / ' + Math.round(t.min) + '°</span>' +
      (t.regen != null ? '<span class="zahl leise wetter-regen">Regen ' + t.regen + ' %</span>' : '') + '</li>';
  }).join('') + '</ul><p class="hinweis klein">Vorhersage für den Ort der Idee, Stand ' + new Date(w.am).toTimeString().slice(0, 5) + ' Uhr. Wetterdaten: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0). Für Bergtouren den Bergwetterbericht vor Ort ansehen.</p>';
}

/* ---------- Notfall ---------- */
function blockNotfall(r) {
  var i = r.ideeId && IDEE[r.ideeId], N = D.notfall;
  if (!i || !N) return '';
  var nummern = N.laender[i.land] || [['112', 'Euro-Notruf']];
  return '<details class="notfall"><summary>Notfall in ' + esc(LAND[i.land] || i.land) + '</summary>' +
    '<ul class="notfall-liste">' + nummern.map(function (x) { return '<li><a class="zahl" href="tel:' + esc(x[0]) + '">' + esc(x[0]) + '</a> ' + esc(x[1]) + '</li>'; }).join('') + '</ul>' +
    (i.koord ? '<p><a href="https://www.openstreetmap.org/search?query=' + encodeURIComponent('Apotheke') + '#map=13/' + i.koord[0] + '/' + i.koord[1] + '" target="_blank" rel="noopener">Apotheken in der Nähe auf der Karte</a></p>' : '') +
    (i.land !== 'DE' ? '<p class="hinweis">' + esc(N.ehic) + '</p>' : '') +
    '<p class="hinweis klein">' + esc(N.hinweis) + ' Quellen: ' + N.quellen.map(function (q) { return '<a href="' + esc(q.url) + '" target="_blank" rel="noopener">' + esc(q.titel) + '</a>'; }).join(', ') + '.</p>' +
    '</details>';
}

/* ---------- Suche über die Ideen ---------- */
function suchNorm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss'); }
var SUCH = new WeakMap();
function suchText(i) {
  if (!SUCH.has(i)) {
    SUCH.set(i, suchNorm([i.titel, i.region, i.land, LAND[i.land], (i.stationen || []).map(function (s) { return s.ort; }).join(' '),
      (i.highlights || []).join(' '), i.passt_weil, i.arten.map(function (a) { return ARTEN[a]; }).join(' '), i.zeiten.map(function (z) { return ZEITEN[z]; }).join(' ')].join(' ')));
  }
  return SUCH.get(i);
}
function passtSuche(i) {
  var q = suchNorm(zustand.suche).trim();
  if (!q) return true;
  var t = suchText(i);
  return q.split(/\s+/).every(function (w) { return t.indexOf(w) >= 0; });
}

/* ---------- Sicherung als Datei ---------- */
var SICHER_PFAD = /^(reisen|reisen\/[A-Za-z0-9_-]+\/listen|stimmen|profil|einfaelle|vorschlaege)$/, SICHER_ID = /^[A-Za-z0-9_-]{1,80}$/;
function alleDokumente() {
  var o = {};
  if (S.art === 'supabase') {
    Object.keys(SB.kopie).forEach(function (p) { var v = sichtbar(SB.kopie[p]); if (Object.keys(v).length) o[p] = v; });
  } else if (S.art === 'lokal') {
    try {
      for (var n = 0; n < localStorage.length; n++) {
        var k = localStorage.key(n);
        if (k.indexOf('zt:') === 0 && k.indexOf('zt:sb:') !== 0) { var p = k.slice(3), v = lokalLies(p); if (Object.keys(v).length) o[p] = v; }
      }
    } catch (e) {}
  } else return null;
  return o;
}
function sicherungZaehlen(dok) { return Object.keys(dok).reduce(function (s, p) { return s + Object.keys(dok[p]).length; }, 0); }
// Datei prüfen: nur bekannte Pfade und einfache Kennungen; liefert { dokumente, n, erstellt } oder einen Fehlertext
function sicherungPruefen(text) {
  var j; try { j = JSON.parse(text); } catch (e) { return 'Die Datei ist kein JSON.'; }
  if (!j || j.format !== 'zenithora-sicherung' || !j.dokumente || typeof j.dokumente !== 'object') return 'Das ist keine Sicherung aus Zenithora.';
  var dok = {};
  Object.keys(j.dokumente).forEach(function (p) {
    if (!SICHER_PFAD.test(p) || !j.dokumente[p] || typeof j.dokumente[p] !== 'object') return;
    Object.keys(j.dokumente[p]).forEach(function (id) {
      var d = j.dokumente[p][id];
      if (SICHER_ID.test(id) && d && typeof d === 'object' && !Array.isArray(d)) { (dok[p] = dok[p] || {})[id] = d; }
    });
  });
  var n = sicherungZaehlen(dok);
  if (!n) return 'In der Datei sind keine Einträge, die Zenithora kennt.';
  return { dokumente: dok, n: n, erstellt: String(j.erstellt || '').slice(0, 10) };
}
// Letzte Sicherung auf diesem Gerät (nur das Datum, im Browser-Speicher); ab 30 Tagen mit Reisen ein deutlicher Hinweis
var SICHER_ERINNERN_TAGE = 30;
function letzteSicherung() { try { var v = localStorage.getItem('zenithora.sicherung'); return /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null; } catch (e) { return null; } }
function sicherungStand() {
  var l = letzteSicherung(), reisen = Object.keys(REISEN).length;
  if (!l) return reisen ? '<p class="sicherung-stand alt">Auf diesem Gerät noch keine Sicherung gespeichert.</p>' : '';
  var n = tageZwischen(l, heuteIso());
  var text = 'Letzte Sicherung auf diesem Gerät: ' + (n <= 0 ? 'heute' : n === 1 ? 'gestern' : 'vor ' + n + ' Tagen') + ' (' + datumLang(l) + ').';
  return '<p class="sicherung-stand' + (n >= SICHER_ERINNERN_TAGE && reisen ? ' alt' : '') + '">' + text + '</p>';
}
function blockSicherung() {
  var dis = S.schreiben ? '' : ' disabled', s = zustand.sicherung;
  var frage = s && s.dokumente
    ? '<div class="frage">' + s.n + ' Einträge aus der Sicherung' + (s.erstellt ? ' vom ' + datumLang(s.erstellt) : '') + ' einlesen? Gleichnamige Einträge werden überschrieben, andere bleiben. ' +
      '<button type="button" class="gefahr" data-sicherung="ja">Ja, einlesen</button> <button type="button" data-sicherung="nein">Abbrechen</button></div>'
    : s && s.fehler ? '<p class="rot">' + esc(s.fehler) + '</p>' : '';
  return '<h2>Sicherung</h2>' +
    '<p class="hinweis">Alle eure Reisen mit Listen, Stimmen, Einfälle und Änderungen am Profil als eine Datei, zum Aufheben oder für ein neues Gerät. Ideen, Vorlagen und Klima gehören nicht dazu, sie liegen ohnehin in der Datenbank.</p>' +
    (S.art === 'db' ? '<p class="hinweis">Auf claude.ai geht die Sicherung nicht; in der Web-App oder auf dem Handy schon.</p>'
      : sicherungStand() + '<div class="knoepfe"><button type="button" class="knopf-haupt" data-sicherung="speichern">Als Datei speichern</button>' +
        '<button type="button" data-sicherung="waehlen"' + dis + '>Datei einlesen</button>' +
        '<input type="file" id="sicherung-datei" accept="application/json,.json" hidden></div>' + frage);
}
function sicherungSpeichern() {
  var dok = alleDokumente(); if (!dok) return;
  var text = JSON.stringify({ format: 'zenithora-sicherung', version: 1, erstellt: new Date().toISOString(), dokumente: dok }, null, 1);
  speichereDatei('zenithora-sicherung-' + heuteIso() + '.json', text, 'application/json', 'Sicherung gespeichert (' + sicherungZaehlen(dok) + ' Einträge).').then(function (ok) {
    if (!ok) return;
    try { localStorage.setItem('zenithora.sicherung', heuteIso()); } catch (e) {}
    if (zustand.sicht === 'familie') render();
  });
}
function sicherungEinlesen() {
  var s = zustand.sicherung; if (!s || !s.dokumente || !S.schreiben) return;
  var alle = [];
  Object.keys(s.dokumente).forEach(function (p) { Object.keys(s.dokumente[p]).forEach(function (id) { alle.push(setze(p, id, s.dokumente[p][id])); }); });
  zustand.sicherung = null;
  Promise.all(alle).then(function () { melde(s.n + ' Einträge eingelesen.'); abonniereReise(); render(); });
}

/* ---------- Ereignisse ---------- */
KLICK.push(function (t) {
  if (t.dataset.wetterNeu) { delete WETTER[t.dataset.wetterNeu]; render(); return true; }
  if (t.dataset.sicherung) {
    var a = t.dataset.sicherung;
    if (a === 'speichern') sicherungSpeichern();
    else if (a === 'waehlen') { zustand.sicherung = null; $('sicherung-datei').click(); }
    else if (a === 'ja') sicherungEinlesen();
    else { zustand.sicherung = null; render(); }
    return true;
  }
  return false;
});
AENDERUNG.push(function (el, ev) {
  if (el.id === 'f-suche' && ev.type === 'input') { zustand.suche = el.value; ANSICHT.ideen(); return true; }
  if (el.id === 'sicherung-datei' && ev.type === 'change') {
    var f = el.files && el.files[0]; if (!f) return true;
    var leser = new FileReader();
    leser.onload = function () { var e = sicherungPruefen(String(leser.result)); zustand.sicherung = typeof e === 'string' ? { fehler: e } : e; render(); };
    leser.onerror = function () { zustand.sicherung = { fehler: 'Die Datei ließ sich nicht lesen.' }; render(); };
    leser.readAsText(f);
    return true;
  }
  if (ev.type === 'change' && U_FELD[el.id] && zustand.reise && REISEN[zustand.reise]) {
    var u = {}; u[U_FELD[el.id]] = el.value.trim(); kopfAendern({ unterkunft: u }); return true;
  }
  return false;
});
SENDEN.push(function (form) {
  if (form.dataset.neu !== 'ablauf' || !zustand.reise) return false;
  var was = $('a-was').value.trim(); if (!was) return true;
  itemAendern('ablauf', neueId('a'), { tag: $('a-tag').value, zeit: $('a-zeit').value, was: was, wo: $('a-wo').value.trim(), link: /^https:\/\//.test($('a-link').value.trim()) ? $('a-link').value.trim() : '' });
  return true;
});

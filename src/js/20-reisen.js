/* Unsere Reisen: aus einer Idee wird eine Reise mit To-dos, Packliste, Buchungen und Budget.
   Speicher: reisen/<id> (Kopf) und reisen/<id>/listen/{todos,packen,buchungen,plan}, jede Liste ein Dokument
   mit items/<itemId>. Änderungen gehen als Zusammenführung (aendere), damit zwei Personen gleichzeitig abhaken können. */
function listenPfad(id) { return 'reisen/' + id + '/listen'; }
function items(liste) {
  var it = (LISTEN && LISTEN[liste] && LISTEN[liste].items) || {};
  return Object.keys(it).filter(function (k) { return !it[k].geloescht; }).map(function (k) { var o = kopie(it[k]); o.id = k; return o; });
}
function passtVorlage(wenn, idee, zeit) {
  if (!wenn) return true;
  if (!idee) return !(wenn.land || wenn.nicht_land || wenn.anreise || wenn.arten) && !!wenn.zeiten && wenn.zeiten.indexOf(zeit) >= 0;
  if (wenn.land && wenn.land.indexOf(idee.land) < 0) return false;
  if (wenn.nicht_land && wenn.nicht_land.indexOf(idee.land) >= 0) return false;
  if (wenn.anreise && !wenn.anreise.some(function (a) { return idee.anreise.indexOf(a) >= 0; })) return false;
  if (wenn.arten && !wenn.arten.some(function (a) { return idee.arten.indexOf(a) >= 0; })) return false;
  if (wenn.zeiten && wenn.zeiten.indexOf(zeit) < 0) return false;
  return true;
}
function todoFristen(von, zeit, idee) {
  var o = {};
  V.todos.forEach(function (v, n) {
    if (!passtVorlage(v.wenn, idee, zeit)) return;
    var tage = zeit === 'sommer' && v.tage_sommer ? v.tage_sommer : v.tage;
    o['v' + String(n).padStart(2, '0')] = { text: v.text, frist: von ? plusTage(von, -tage) : '', erledigt: false, vorlage: true };
  });
  return o;
}
function neueReise(ideeId, ferienId) {
  if (!S.schreiben) return;
  var idee = ideeId ? IDEE[ideeId] : null;
  var f = ferienId ? F.ferien.filter(function (x) { return x.id === ferienId; })[0] || null : idee ? ferienFuer(idee.zeiten) : null;
  var zeit = f ? (f.zeit || '') : (idee ? idee.zeiten[0] : '');
  var von = f ? (f.reise_ab || f.von) : '';
  var n = idee ? parseInt((String(idee.dauer).match(/\d+/) || ['5'])[0], 10) : f ? Math.min(7, tageZwischen(von, f.bis) + 1) : 5;
  var bis = von ? plusTage(von, n - 1) : '';
  if (f && bis > f.bis) bis = f.bis;
  var id = neueId('r');
  var kopf = {
    titel: idee ? idee.titel : f ? f.name + ' ' + f.von.slice(0, 4) : 'Neue Reise', ideeId: ideeId || '', ferien: f ? f.id : '', zeit: zeit,
    von: von, bis: bis, status: idee ? 'favorit' : 'idee', budget: null, notiz: '', angelegt: new Date().toISOString(), von_person: S.ich
  };
  var packen = {};
  V.packen.forEach(function (v, k) {
    if (passtVorlage(v.wenn, idee, zeit)) packen['p' + String(k).padStart(2, '0')] = { text: v.text, kat: v.kat, wer: '', gepackt: false };
  });
  REISEN[id] = kopf;
  zustand.sicht = 'reisen'; zustand.reise = id; zustand.reiseTab = 'ueberblick'; merkAnsicht();
  LISTEN = { todos: { items: todoFristen(von, zeit, idee) }, packen: { items: packen }, buchungen: { items: {} } };
  render();
  setze('reisen', id, kopf);
  setze(listenPfad(id), 'todos', LISTEN.todos);
  setze(listenPfad(id), 'packen', LISTEN.packen);
  setze(listenPfad(id), 'buchungen', LISTEN.buchungen).then(function () { abonniereReise(); });
  melde(idee ? 'Reise angelegt, mit To-dos und Packliste für dieses Ziel.' : f ? 'Reise für die ' + f.name + ' angelegt. Ziel und Namen im Überblick eintragen.' : 'Leere Reise angelegt.');
}
function loescheReise(id) {
  ['todos', 'packen', 'buchungen', 'plan', 'ablauf'].forEach(function (l) { weg(listenPfad(id), l); });
  weg('reisen', id);
  delete REISEN[id];
  zustand.reise = null; zustand.loeschFrage = false; LISTEN = null; merkAnsicht();
  abonniereReise(); render();
}
function itemAendern(liste, itemId, felder) {
  if (!S.schreiben || !zustand.reise) return;
  var patch = { items: {} }; patch.items[itemId] = felder;
  LISTEN = LISTEN || {}; LISTEN[liste] = mische(LISTEN[liste] || { items: {} }, patch);
  aendere(listenPfad(zustand.reise), liste, patch);
  if (liste === 'buchungen') summenMerken(); else render();
}
// Gebucht und davon offen stehen auch im Kopf der Reise, damit die Reiseliste das Jahresbudget zeigen kann,
// ohne alle Listen zu laden.
function summenMerken() {
  var r = REISEN[zustand.reise]; if (!r) return;
  var g = Math.round(summeBuchungen() * 100) / 100, o = Math.round(offeneBuchungen() * 100) / 100;
  if (r.gebucht === g && r.offen === o) { render(); return; }
  kopfAendern({ gebucht: g, offen: o });
}
function kopfAendern(felder) {
  if (!S.schreiben || !zustand.reise) return;
  REISEN[zustand.reise] = mische(kopie(REISEN[zustand.reise]) || {}, felder);
  aendere('reisen', zustand.reise, felder);
  render();
}

/* ---------- Kennzahlen ---------- */
function stand(liste, feld) {
  var a = items(liste); return { fertig: a.filter(function (x) { return x[feld]; }).length, alle: a.length };
}
function summeBuchungen() { return items('buchungen').reduce(function (s, b) { return s + (Number(b.kosten) || 0); }, 0); }
function offeneBuchungen() { return items('buchungen').filter(function (b) { return !b.bezahlt; }).reduce(function (s, b) { return s + (Number(b.kosten) || 0); }, 0); }
function balken(teil, ganz, warn) {
  var p = ganz ? Math.min(100, Math.round(teil / ganz * 100)) : 0;
  return '<div class="balken' + (warn ? ' warn' : '') + '" role="img" aria-label="' + p + ' Prozent"><span style="width:' + p + '%"></span></div>';
}
function lage(r) {
  if (!r.von) return '';
  var c = countdown(r);
  if (c) return ' · ' + c;
  if (r.bis && r.bis < heuteIso()) return ' · vorbei';
  return '';
}

/* ---------- Ansicht ---------- */
ANSICHT.reisen = function () {
  var el = $('ansicht-reisen');
  if (zustand.reise && !REISEN[zustand.reise]) zustand.reise = null;
  if (!zustand.reise) { el.innerHTML = reiseListe(); return; }
  el.innerHTML = reiseDetail(zustand.reise, REISEN[zustand.reise]);
};
function reiseListe() {
  var ids = Object.keys(REISEN).sort(function (a, b) { return String(REISEN[a].von || '9').localeCompare(String(REISEN[b].von || '9')); });
  var kopf = '<div class="abschnitt-kopf"><h2>Unsere Reisen</h2><button type="button" class="haupt" data-neue-reise="1"' + (S.schreiben ? '' : ' disabled') + '>Leere Reise anlegen</button></div>';
  if (!ids.length) return kopf + '<div class="leer">Noch keine Reise. Bei einer Idee auf „Als Reise planen“ tippen: Dann entstehen To-dos und Packliste passend zum Ziel. Unter „Ferien“ geht es auch ohne Idee.</div>';
  return kopf + jahresbudget(ids) + '<div class="reisen">' + ids.map(function (id) {
    var r = REISEN[id];
    return '<button type="button" class="reise-kachel" data-reise-oeffnen="' + esc(id) + '">' +
      '<span class="status s-' + esc(r.status) + '">' + esc(STATUS[r.status] || r.status) + '</span>' +
      '<b>' + esc(r.titel) + '</b>' +
      '<span class="leise zahl">' + (r.von ? datum(r.von) + '–' + datumLang(r.bis) : 'Datum offen') + lage(r) + '</span>' +
      (r.budget || r.gebucht ? '<span class="leise zahl">' + [r.budget ? 'Budget ' + euro(r.budget) : '', r.gebucht ? 'gebucht ' + euro(r.gebucht) : ''].filter(Boolean).join(' · ') + '</span>' : '') +
      '</button>';
  }).join('') + '</div>';
}
// Jahresbudget: je Kalenderjahr der Abreise die Budgets und Buchungen aller Reisen
function jahresbudget(ids) {
  var j = {};
  ids.forEach(function (id) {
    var r = REISEN[id], jahr = r.von ? r.von.slice(0, 4) : 'ohne Datum';
    var x = j[jahr] = j[jahr] || { budget: 0, gebucht: 0, offen: 0, reisen: 0, ohneBudget: 0 };
    x.reisen++; x.budget += Number(r.budget) || 0; x.gebucht += Number(r.gebucht) || 0; x.offen += Number(r.offen) || 0;
    if (!r.budget) x.ohneBudget++;
  });
  var jahre = Object.keys(j).sort();
  if (!jahre.some(function (k) { return j[k].budget || j[k].gebucht; })) return '';
  return '<div class="jahresbudget">' + jahre.map(function (k) {
    var x = j[k];
    return '<div><span class="etikett">' + esc(k) + ' · ' + x.reisen + (x.reisen === 1 ? ' Reise' : ' Reisen') + '</span>' +
      '<b class="zahl">' + euro(x.gebucht) + (x.budget ? ' / ' + euro(x.budget) : '') + '</b>' +
      (x.budget ? balken(x.gebucht, x.budget, x.gebucht > x.budget) : '') +
      '<span class="leise">' + ['gebucht' + (x.budget ? ' von geplant' : ''), x.offen ? 'davon offen ' + euro(x.offen) : '', x.ohneBudget && x.budget ? x.ohneBudget + ' ohne Budget' : ''].filter(Boolean).join(' · ') + '</span></div>';
  }).join('') + '</div>';
}
var TABS = { ueberblick: 'Überblick', ablauf: 'Ablauf', todos: 'To-dos', packen: 'Packliste', buchungen: 'Buchungen', plan: 'Tagesplan', rueckblick: 'Rückblick' };
function reiseDetail(id, r) {
  var tabs = Object.keys(TABS).map(function (k) {
    return '<button type="button" data-reise-tab="' + k + '" aria-pressed="' + (zustand.reiseTab === k) + '">' + TABS[k] + '</button>';
  }).join('');
  var inhalt = !LISTEN ? '<div class="leer">Lade die Reise …</div>' : ({
    ueberblick: tabUeberblick, ablauf: tabAblauf, todos: tabTodos, packen: tabPacken, buchungen: tabBuchungen, plan: tabPlan, rueckblick: tabRueckblick
  }[zustand.reiseTab] || tabUeberblick)(id, r);
  return '<div class="abschnitt-kopf"><button type="button" class="zurueck" data-reise-oeffnen="">← Alle Reisen</button>' +
    '<span class="status s-' + esc(r.status) + '">' + esc(STATUS[r.status] || r.status) + '</span></div>' +
    '<h2>' + esc(r.titel) + '</h2>' +
    '<p class="leise zahl">' + (r.von ? wochentag(r.von) + ' ' + datum(r.von) + ' bis ' + wochentag(r.bis || r.von) + ' ' + datumLang(r.bis) : 'Datum offen') + lage(r) + '</p>' +
    '<nav class="tabs" aria-label="Bereiche der Reise">' + tabs + '</nav>' + inhalt;
}
function tabUeberblick(id, r) {
  var dis = S.schreiben ? '' : ' disabled';
  var td = stand('todos', 'erledigt'), pk = stand('packen', 'gepackt');
  var heute = heuteIso();
  var offen = items('todos').filter(function (t) { return !t.erledigt; }).sort(function (a, b) { return String(a.frist || '9').localeCompare(String(b.frist || '9')); });
  var ueber = offen.filter(function (t) { return t.frist && t.frist < heute; }).length;
  var summe = summeBuchungen();
  var idee = r.ideeId && IDEE[r.ideeId];
  return '<div class="ueberblick">' +
    '<div class="kennzahlen">' +
    '<div><span class="etikett">To-dos</span><b class="zahl">' + td.fertig + ' / ' + td.alle + '</b>' + balken(td.fertig, td.alle) +
    (ueber ? '<span class="rot">' + ueber + ' überfällig</span>' : '<span class="leise">' + (offen.length ? offen.length + ' offen' : 'alles erledigt') + '</span>') + '</div>' +
    '<div><span class="etikett">Packliste</span><b class="zahl">' + pk.fertig + ' / ' + pk.alle + '</b>' + balken(pk.fertig, pk.alle) + '<span class="leise">gepackt</span></div>' +
    '<div><span class="etikett">Budget</span><b class="zahl">' + euro(summe) + (r.budget ? ' / ' + euro(r.budget) : '') + '</b>' +
    (r.budget ? balken(summe, r.budget, summe > r.budget) : '') +
    '<span class="leise">' + (r.budget ? (summe > r.budget ? 'über dem Plan' : 'noch ' + euro(r.budget - summe) + ' frei') : 'gebucht; Budget unten eintragen') + '</span></div>' +
    '</div>' +
    (offen.length ? '<h3>Als Nächstes</h3><ul class="naechste-todos">' + offen.slice(0, 4).map(function (t) {
      return '<li><span class="zahl ' + (t.frist && t.frist < heute ? 'rot' : 'leise') + '">' + (t.frist ? datum(t.frist) : '–') + '</span> ' + esc(t.text) + '</li>';
    }).join('') + '</ul>' : '') +
    blockWetter(r) + blockUnterkunft(r) +
    '<form class="felder" data-reise-kopf="1">' +
    '<label for="r-titel">Name der Reise</label><input id="r-titel" value="' + esc(r.titel) + '" maxlength="80"' + dis + '>' +
    '<div class="zwei"><div><label for="r-von">Von</label><input id="r-von" type="date" value="' + esc(r.von) + '"' + dis + '></div>' +
    '<div><label for="r-bis">Bis</label><input id="r-bis" type="date" value="' + esc(r.bis) + '"' + dis + '></div></div>' +
    '<div class="zwei"><div><label for="r-status">Stand</label><select id="r-status"' + dis + '>' +
    Object.keys(STATUS).map(function (k) { return '<option value="' + k + '"' + (r.status === k ? ' selected' : '') + '>' + STATUS[k] + '</option>'; }).join('') +
    '</select></div><div><label for="r-budget">Budget in Euro</label><input id="r-budget" type="number" min="0" step="10" inputmode="decimal" value="' + (r.budget == null ? '' : esc(r.budget)) + '"' + dis + '></div></div>' +
    '<label for="r-notiz">Notiz</label><textarea id="r-notiz" rows="3" maxlength="2000"' + dis + '>' + esc(r.notiz || '') + '</textarea>' +
    '<p class="hinweis">Wird beim Verlassen eines Feldes gespeichert. Ändert ihr das Abreisedatum, rücken die Fristen der Vorlagen-To-dos mit.</p>' +
    '</form>' +
    (idee && idee.koord ? '<div class="vor-ort"><div><b>Touren vor Ort planen</b><p class="hinweis">Gipfel &amp; Gasse öffnet die Karte am Ziel: Wanderwege, Hütten und Einkehr, Wasserfälle, Wetter, Route mit Gehzeit und Kinderwagen-Check; mit der Android-App auch offline und mit Ansagen.</p></div>' +
      '<a class="knopf-link gug" href="' + gugLink(idee.koord, r.titel) + '" target="_blank" rel="noopener">In Gipfel &amp; Gasse öffnen</a></div>' : '') +
    blockGugReise(id, r) +
    blockNotfall(r) +
    '<div class="knoepfe">' +
    '<button type="button" class="knopf-haupt" data-ics="1">In den Kalender</button>' +
    (idee ? '<button type="button" data-zeige="' + esc(idee.id) + '">Idee „' + esc(kurztitel(idee.titel)) + '“ ansehen</button>' : '') +
    '</div><p class="hinweis">„In den Kalender“ speichert eine Kalenderdatei mit der Reise, allen offenen To-dos mit Frist (Erinnerung am Vortag um 9 Uhr), die Termine aus dem Ablauf und die Storno-Fristen der Buchungen. Öffnen fügt sie in euren Kalender ein.</p>' +
    (S.schreiben ? (zustand.loeschFrage
      ? '<div class="frage">Reise mit allen Listen löschen? <button type="button" class="gefahr" data-reise-loeschen="ja">Ja, löschen</button> <button type="button" data-reise-loeschen="nein">Abbrechen</button></div>'
      : '<p><button type="button" class="leise-knopf" data-reise-loeschen="fragen">Reise löschen</button></p>') : '') +
    '</div>';
}
function checkZeile(liste, it, feld, text, extra) {
  var dis = S.schreiben ? '' : ' disabled';
  return '<li class="' + (it[feld] ? 'fertig' : '') + '"><input type="checkbox" id="' + liste + '-' + esc(it.id) + '" data-haken="' + liste + '" data-item="' + esc(it.id) + '" data-feld="' + feld + '"' +
    (it[feld] ? ' checked' : '') + dis + '><label for="' + liste + '-' + esc(it.id) + '">' + text + '</label>' + (extra || '') +
    (S.schreiben ? '<button type="button" class="weg" data-weg="' + liste + '" data-item="' + esc(it.id) + '" aria-label="Entfernen">×</button>' : '') + '</li>';
}
function tabTodos() {
  var heute = heuteIso();
  var a = items('todos').sort(function (x, y) { return (x.erledigt - y.erledigt) || String(x.frist || '9').localeCompare(String(y.frist || '9')); });
  return '<ul class="haken">' + (a.length ? a.map(function (t) {
    var frist = t.frist ? '<span class="frist zahl ' + (!t.erledigt && t.frist < heute ? 'rot' : 'leise') + '">' + (t.frist < heute && !t.erledigt ? 'überfällig · ' : '') + wochentag(t.frist) + ' ' + datumLang(t.frist) + '</span>' : '';
    return checkZeile('todos', t, 'erledigt', esc(t.text), frist);
  }).join('') : '<li class="leise">Keine To-dos.</li>') + '</ul>' +
    (S.schreiben ? '<form class="neu" data-neu="todos"><label for="n-todo" class="nur-sr">Neues To-do</label><input id="n-todo" maxlength="200" placeholder="Neues To-do" required>' +
      '<label for="n-todo-frist" class="nur-sr">Frist</label><input id="n-todo-frist" type="date"><button type="submit">Hinzufügen</button></form>' : '');
}
function tabPacken() {
  var a = items('packen');
  var reihenfolge = [];
  V.packen.forEach(function (v) { if (reihenfolge.indexOf(v.kat) < 0) reihenfolge.push(v.kat); });
  a.forEach(function (x) { if (reihenfolge.indexOf(x.kat) < 0) reihenfolge.push(x.kat); });
  var pk = stand('packen', 'gepackt');
  var dis = S.schreiben ? '' : ' disabled';
  var gruppen = reihenfolge.map(function (kat) {
    var g = a.filter(function (x) { return x.kat === kat && !(zustand.gepacktAus && x.gepackt); });
    if (!g.length) return '';
    return '<h3>' + esc(kat) + '</h3><ul class="haken">' + g.map(function (x) {
      var wer = '<label for="wer-' + esc(x.id) + '" class="nur-sr">Wer packt</label><select class="wer-wahl" id="wer-' + esc(x.id) + '" data-wer="' + esc(x.id) + '"' + dis + '><option value="">wer?</option>' +
        P.personen.map(function (p) { return '<option' + (x.wer === p ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>';
      return checkZeile('packen', x, 'gepackt', esc(x.text), wer);
    }).join('') + '</ul>';
  }).join('');
  return '<div class="abschnitt-kopf"><span class="zahl">' + pk.fertig + ' von ' + pk.alle + ' gepackt</span>' +
    '<span class="knoepfe"><button type="button" data-gepackt-aus="1" aria-pressed="' + zustand.gepacktAus + '">Gepacktes ausblenden</button>' +
    '<button type="button" data-pack-text="1" aria-pressed="' + !!zustand.packText + '">Als Text</button></span></div>' +
    balken(pk.fertig, pk.alle) +
    (zustand.packText ? '<div class="pack-text"><label for="pack-text">Packliste zum Kopieren, z. B. in eine Notiz oder einen Chat</label>' +
      '<textarea id="pack-text" rows="12" readonly>' + esc(packText()) + '</textarea>' +
      '<div class="knoepfe"><button type="button" class="knopf-haupt" data-pack-kopieren="1">Kopieren</button><button type="button" data-pack-datei="1">Als Datei speichern</button></div></div>' : '') +
    (gruppen || '<div class="leer">Alles gepackt.</div>') +
    (S.schreiben ? '<form class="neu" data-neu="packen"><label for="n-pack" class="nur-sr">Neuer Eintrag</label><input id="n-pack" maxlength="120" placeholder="Was noch mit muss" required>' +
      '<label for="n-pack-kat" class="nur-sr">Kategorie</label><select id="n-pack-kat">' + reihenfolge.concat(reihenfolge.indexOf('Sonstiges') < 0 ? ['Sonstiges'] : []).map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('') +
      '</select><button type="submit">Hinzufügen</button></form>' : '');
}
// Packliste als Text: nach Kategorie, [x] = gepackt, wer packt in Klammern
function packText() {
  var r = REISEN[zustand.reise] || {}, a = items('packen'), reihenfolge = [];
  V.packen.forEach(function (v) { if (reihenfolge.indexOf(v.kat) < 0) reihenfolge.push(v.kat); });
  a.forEach(function (x) { if (reihenfolge.indexOf(x.kat) < 0) reihenfolge.push(x.kat); });
  var zeilen = ['Packliste: ' + (r.titel || 'Reise') + (r.von ? ' (' + datum(r.von) + '–' + datumLang(r.bis) + ')' : ''), ''];
  reihenfolge.forEach(function (kat) {
    var g = a.filter(function (x) { return x.kat === kat; });
    if (!g.length) return;
    zeilen.push(kat);
    g.forEach(function (x) { zeilen.push((x.gepackt ? '[x] ' : '[ ] ') + x.text + (x.wer ? ' (' + x.wer + ')' : '')); });
    zeilen.push('');
  });
  return zeilen.join('\n').trim() + '\n';
}
function kopiereText(text) {
  function rueckfall() {
    var ta = $('pack-text');
    if (ta) { ta.focus(); ta.select(); try { if (document.execCommand('copy')) { melde('Kopiert.'); return; } } catch (e) {} }
    melde('Kopieren geht hier nicht. Den Text markieren und selbst kopieren.');
  }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { melde('Kopiert.'); }, rueckfall);
  else rueckfall();
}
function dateiName(t) { return kurztitel(t).toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '') || 'reise'; }
function tabBuchungen(id, r) {
  var a = items('buchungen').sort(function (x, y) { return String(x.art).localeCompare(String(y.art)); });
  var summe = summeBuchungen(), offen = a.filter(function (b) { return !b.bezahlt; }).reduce(function (s, b) { return s + (Number(b.kosten) || 0); }, 0);
  var heute = heuteIso();
  return '<div class="abschnitt-kopf"><span class="zahl">Gebucht: <b>' + euro(summe) + '</b>' + (offen ? ' · davon offen ' + euro(offen) : '') +
    (r.budget ? ' · Budget ' + euro(r.budget) : '') + '</span></div>' + (r.budget ? balken(summe, r.budget, summe > r.budget) : '') +
    '<ul class="haken buchungen">' + (a.length ? a.map(function (b) {
      var text = '<b>' + esc(b.titel) + '</b> <span class="marke">' + esc(b.art) + '</span>' +
        '<span class="leise">' + [b.nummer ? 'Nr. ' + esc(b.nummer) : '', b.storno_bis ? '<span class="' + (b.storno_bis < heute ? '' : b.storno_bis <= plusTage(heute, 14) ? 'rot' : '') + '">kostenlos stornierbar bis ' + datumLang(b.storno_bis) + '</span>' : '',
          /^https:\/\//.test(b.link || '') ? '<a href="' + esc(b.link) + '" target="_blank" rel="noopener">Link</a>' : ''].filter(Boolean).join(' · ') + '</span>';
      return checkZeile('buchungen', b, 'bezahlt', text, '<span class="betrag zahl">' + euro(Number(b.kosten) || 0) + (b.bezahlt ? ' bezahlt' : ' offen') + '</span>' +
        (S.schreiben ? '<button type="button" class="leise-knopf bearbeiten" data-buchung-bearbeiten="' + esc(b.id) + '">Bearbeiten</button>' : ''));
    }).join('') : '<li class="leise">Noch nichts gebucht. Haken = bezahlt.</li>') + '</ul>' +
    (S.schreiben ? buchungsForm() : '');
}
function buchungsForm() {
  var e = zustand.buchungBearbeiten && items('buchungen').filter(function (b) { return b.id === zustand.buchungBearbeiten; })[0];
  if (zustand.buchungBearbeiten && !e) zustand.buchungBearbeiten = null;
  var w = e || {}, wert = function (k) { return w[k] == null ? '' : esc(w[k]); };
  var arten = V.buchungsarten.concat(w.art && V.buchungsarten.indexOf(w.art) < 0 ? [w.art] : []);
  return '<form class="felder neu-buchung' + (e ? ' bearbeiten' : '') + '" data-neu="buchungen" id="buchung-form">' +
    (e ? '<h3>Buchung bearbeiten</h3>' : '') +
    '<div class="zwei"><div><label for="b-art">Art</label><select id="b-art">' + arten.map(function (k) { return '<option' + (w.art === k ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') + '</select></div>' +
    '<div><label for="b-titel">Was</label><input id="b-titel" maxlength="100" required placeholder="z. B. Ferienwohnung am See" value="' + wert('titel') + '"></div></div>' +
    '<div class="zwei"><div><label for="b-kosten">Kosten in Euro</label><input id="b-kosten" type="number" min="0" step="0.01" inputmode="decimal" value="' + (e ? esc(Number(w.kosten) || 0) : '') + '"></div>' +
    '<div><label for="b-storno">Kostenlos stornierbar bis</label><input id="b-storno" type="date" value="' + wert('storno_bis') + '"></div></div>' +
    '<div class="zwei"><div><label for="b-nummer">Buchungsnummer</label><input id="b-nummer" maxlength="60" value="' + wert('nummer') + '"></div>' +
    '<div><label for="b-link">Link</label><input id="b-link" type="url" maxlength="300" placeholder="https://" value="' + wert('link') + '"></div></div>' +
    '<div class="knoepfe"><button type="submit" class="haupt">' + (e ? 'Änderung speichern' : 'Buchung hinzufügen') + '</button>' +
    (e ? '<button type="button" data-buchung-bearbeiten="">Abbrechen</button>' : '') + '</div></form>';
}

/* ---------- Ereignisse ---------- */
KLICK.push(function (t) {
  if (t.dataset.planen) { neueReise(t.dataset.planen); return true; }
  if (t.dataset.neueReise) { neueReise(null, t.dataset.ferien || null); return true; }
  if (t.dataset.reiseOeffnen != null) {
    zustand.sicht = 'reisen'; zustand.reise = t.dataset.reiseOeffnen || null; zustand.reiseTab = 'ueberblick'; zustand.loeschFrage = false; zustand.buchungBearbeiten = null;
    LISTEN = null; merkAnsicht(); abonniereReise(); render(); window.scrollTo(0, 0); return true;
  }
  if (t.dataset.reiseTab) { zustand.reiseTab = t.dataset.reiseTab; zustand.buchungBearbeiten = null; render(); return true; }
  if (t.dataset.reiseLoeschen) {
    if (t.dataset.reiseLoeschen === 'fragen') zustand.loeschFrage = true;
    else if (t.dataset.reiseLoeschen === 'ja') { loescheReise(zustand.reise); return true; }
    else zustand.loeschFrage = false;
    render(); return true;
  }
  if (t.dataset.weg) { itemAendern(t.dataset.weg, t.dataset.item, { geloescht: true }); return true; }
  if (t.dataset.gepacktAus) { zustand.gepacktAus = !zustand.gepacktAus; render(); return true; }
  if (t.dataset.buchungBearbeiten != null) {
    zustand.buchungBearbeiten = t.dataset.buchungBearbeiten || null; render();
    var bf = $('buchung-form'); if (bf && zustand.buchungBearbeiten) { bf.scrollIntoView({ block: 'center' }); $('b-titel').focus(); }
    return true;
  }
  if (t.dataset.packText) { zustand.packText = !zustand.packText; render(); return true; }
  if (t.dataset.packKopieren) { kopiereText(packText()); return true; }
  if (t.dataset.packDatei) { var rr = REISEN[zustand.reise]; speichereDatei('packliste-' + dateiName(rr ? rr.titel : 'reise') + '.txt', packText(), 'text/plain', 'Packliste gespeichert.'); return true; }
  return false;
});
AENDERUNG.push(function (el, ev) {
  if (ev.type !== 'change') return false;
  if (el.dataset.haken) {
    var f = {}; f[el.dataset.feld] = el.checked;
    itemAendern(el.dataset.haken, el.dataset.item, f); return true;
  }
  if (el.dataset.wer) { itemAendern('packen', el.dataset.wer, { wer: el.value }); return true; }
  var r = zustand.reise && REISEN[zustand.reise];
  if (!r) return false;
  if (el.id === 'r-titel' && el.value.trim()) { kopfAendern({ titel: el.value.trim() }); return true; }
  if (el.id === 'r-status') { kopfAendern({ status: el.value }); return true; }
  if (el.id === 'r-notiz') { kopfAendern({ notiz: el.value }); return true; }
  if (el.id === 'r-budget') { kopfAendern({ budget: el.value === '' ? null : Math.max(0, Number(el.value)) }); return true; }
  if (el.id === 'r-bis') { kopfAendern({ bis: el.value }); return true; }
  if (el.id === 'r-von') {
    var alt = r.von, neu = el.value;
    kopfAendern({ von: neu });
    if (alt && neu && alt !== neu) {
      var d = tageZwischen(alt, neu), patch = { items: {} };
      items('todos').forEach(function (t) { if (t.vorlage && !t.erledigt && t.frist) patch.items[t.id] = { frist: plusTage(t.frist, d) }; });
      if (Object.keys(patch.items).length) { LISTEN.todos = mische(LISTEN.todos, patch); aendere(listenPfad(zustand.reise), 'todos', patch); }
      if (r.bis) kopfAendern({ bis: plusTage(r.bis, d) });
    }
    return true;
  }
  return false;
});
SENDEN.push(function (form) {
  var liste = form.dataset.neu;
  if (!liste || !zustand.reise || liste === 'ablauf') return false;
  var id = neueId('n');
  if (liste === 'todos') itemAendern('todos', id, { text: $('n-todo').value.trim(), frist: $('n-todo-frist').value, erledigt: false });
  if (liste === 'packen') itemAendern('packen', id, { text: $('n-pack').value.trim(), kat: $('n-pack-kat').value, wer: '', gepackt: false });
  if (liste === 'buchungen') {
    var felder = {
      art: $('b-art').value, titel: $('b-titel').value.trim(), kosten: $('b-kosten').value === '' ? 0 : Number($('b-kosten').value),
      storno_bis: $('b-storno').value, nummer: $('b-nummer').value.trim(), link: $('b-link').value.trim()
    };
    var alt = zustand.buchungBearbeiten;
    if (alt) { zustand.buchungBearbeiten = null; itemAendern('buchungen', alt, felder); melde('Buchung geändert.'); }
    else { felder.bezahlt = false; itemAendern('buchungen', id, felder); }
  }
  return true;
});

/* ---------- Kalender (.ics) ---------- */
function icsText(t) { return String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function icsTag(iso) { return iso.replace(/-/g, ''); }
function icsFalten(z) { var o = [], s = z; while (s.length > 74) { o.push(s.slice(0, 74)); s = ' ' + s.slice(74); } o.push(s); return o.join('\r\n'); }
function icsReise(id, r) {
  var jetzt = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  var ev = [];
  function termin(uid, tag, bisTag, titel, text, erinnern) {
    var z = ['BEGIN:VEVENT', 'UID:' + uid + '@zenithora', 'DTSTAMP:' + jetzt, 'DTSTART;VALUE=DATE:' + icsTag(tag),
      'DTEND;VALUE=DATE:' + icsTag(plusTage(bisTag || tag, 1)), 'SUMMARY:' + icsText(titel)];
    if (text) z.push('DESCRIPTION:' + icsText(text));
    if (erinnern) z.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(titel), 'TRIGGER:-PT15H', 'END:VALARM');
    z.push('END:VEVENT');
    ev.push(z.map(icsFalten).join('\r\n'));
  }
  if (r.von) termin(id + '-reise', r.von, r.bis || r.von, r.titel, 'Reise aus Zenithora', false);
  items('todos').forEach(function (t) { if (!t.erledigt && t.frist) termin(id + '-todo-' + t.id, t.frist, null, 'To-do: ' + t.text, r.titel, true); });
  items('ablauf').forEach(function (a) {
    if (!a.tag) return;
    if (!a.zeit) { termin(id + '-ablauf-' + a.id, a.tag, null, a.was, [a.wo, r.titel].filter(Boolean).join(', '), false); return; }
    var beginn = icsTag(a.tag) + 'T' + a.zeit.replace(':', '') + '00';
    ev.push(['BEGIN:VEVENT', 'UID:' + id + '-ablauf-' + a.id + '@zenithora', 'DTSTAMP:' + jetzt, 'DTSTART:' + beginn, 'DURATION:PT1H',
      'SUMMARY:' + icsText(a.was), 'DESCRIPTION:' + icsText([a.wo, r.titel].filter(Boolean).join(', ')), 'BEGIN:VALARM', 'ACTION:DISPLAY',
      'DESCRIPTION:' + icsText(a.was), 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT'].map(icsFalten).join('\r\n'));
  });
  items('buchungen').forEach(function (b) { if (b.storno_bis) termin(id + '-storno-' + b.id, b.storno_bis, null, 'Letzter Tag kostenlos stornieren: ' + b.titel, r.titel + (b.nummer ? ', Nr. ' + b.nummer : ''), true); });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zenithora//DE', 'CALSCALE:GREGORIAN'].concat(ev, ['END:VCALENDAR']).join('\r\n') + '\r\n';
}
// Liefert true, wenn die Datei gespeichert oder geteilt wurde
function speichereDatei(name, text, typ, meldung) {
  meldung = meldung || 'Kalenderdatei gespeichert.';
  if (S.downloads) {
    return S.downloads.save({ filename: name, data: text }).then(function () { melde(meldung); return true; },
      function (e) { if (!(e && /cancel|declin|abort/i.test(String(e.code || e.message)))) melde('Die Datei wurde nicht gespeichert.'); return false; });
  }
  // Android-App: ein Download-Link geht in der WebView nicht; Datei im Cache ablegen und über „Teilen“ anbieten
  // (Kalender, Drive, Mail …). Plugins @capacitor/filesystem und @capacitor/share.
  var cap = window.Capacitor, pl = cap && cap.Plugins;
  if (pl && pl.Filesystem && pl.Share && cap.isNativePlatform && cap.isNativePlatform()) {
    return pl.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' }).then(function (r) {
      return pl.Share.share({ title: name, url: r.uri, dialogTitle: name });
    }).then(function () { melde(meldung.replace('gespeichert', 'geteilt')); return true; }, function (e) {
      if (!(e && /cancel|abbr/i.test(String(e.message || e)))) melde('Die Datei wurde nicht geteilt.');
      return false;
    });
  }
  try {
    var url = URL.createObjectURL(new Blob([text], { type: typ }));
    var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    melde(meldung);
  } catch (e) { melde('Speichern geht hier nicht.'); return Promise.resolve(false); }
  return Promise.resolve(true);
}

/* ---------- Rückblick nach der Reise ---------- */
function tabRueckblick(id, r) {
  var rb = r.rueckblick || {}, dis = S.schreiben ? '' : ' disabled';
  var vorbei = r.bis && r.bis < heuteIso();
  var sterne = P.personen.map(function (p, n) {
    var w = (rb.sterne || {})[p] || 0;
    var knoepfe = [1, 2, 3, 4, 5].map(function (k) {
      return '<button type="button" class="stern-wahl" data-rb-stern="' + n + '" data-wert="' + k + '" aria-pressed="' + (k <= w) + '" aria-label="' + k + ' von 5"' + dis + '>★</button>';
    }).join('');
    return '<div class="rb-person"><span>' + esc(p) + '</span><span class="sterne">' + knoepfe + '</span></div>';
  }).join('');
  var nochmal = ['ja', 'vielleicht', 'nein'].map(function (k) {
    return '<button type="button" class="chip" data-rb-nochmal="' + k + '" aria-pressed="' + (rb.nochmal === k) + '"' + dis + '>' + { ja: 'Ja, gern wieder', vielleicht: 'Vielleicht', nein: 'Eher nicht' }[k] + '</button>';
  }).join('');
  return blockUnterwegs(id, r) + (vorbei ? '' : '<p class="hinweis">Der Rückblick ist für nach der Reise gedacht. Ausfüllen geht trotzdem jederzeit.</p>') +
    '<div class="felder rueckblick">' +
    '<h3>Wie war es?</h3><div class="rb-sterne">' + sterne + '</div>' +
    '<h3>Nochmal hin?</h3><div class="gruppe">' + nochmal + '</div>' +
    '<label for="rb-gut">Was war richtig gut?</label><textarea id="rb-gut" rows="3" maxlength="1500"' + dis + '>' + esc(rb.gut || '') + '</textarea>' +
    '<label for="rb-weniger">Was würdet ihr anders machen?</label><textarea id="rb-weniger" rows="3" maxlength="1500"' + dis + '>' + esc(rb.weniger || '') + '</textarea>' +
    '<p class="hinweis">„Nochmal hin?“ fließt in die Sortierung „Am besten passend“ ein: Ideen derselben Art rücken nach oben oder unten.</p>' +
    '</div>' +
    (rb.archiviert ? '<p class="leise">Steht im Archiv „Da waren wir“.</p>'
      : '<p><button type="button" class="knopf-haupt" data-rb-archiv="1"' + dis + '>Ins Archiv „Da waren wir“ übernehmen</button></p>' +
        '<p class="hinweis">Trägt die Orte der Reise in euer Archiv ein und setzt die Reise auf „Vorbei“. Danach schlägt Zenithora diese Orte nicht mehr vor.</p>');
}
function rueckblickAendern(felder) {
  var r = REISEN[zustand.reise]; if (!r) return;
  var rb = mische(kopie(r.rueckblick) || {}, felder);
  kopfAendern({ rueckblick: rb });
}
function insArchiv() {
  var id = zustand.reise, r = REISEN[id]; if (!r || !S.schreiben) return;
  var idee = r.ideeId && IDEE[r.ideeId];
  var orte = idee && idee.stationen && idee.stationen.length
    ? idee.stationen.map(function (s) { return s.ort.split(/[ (\/]/)[0]; })
    : [kurztitel(r.titel)];
  var jahr = r.von ? Number(r.von.slice(0, 4)) : new Date().getFullYear();
  var eintrag = { jahr: jahr, zeit: ZEITEN[r.zeit] || 'Reise', orte: orte, reise: id };
  if (idee && idee.koord) eintrag.koord = idee.koord;
  var besucht = (P.besucht || []).concat([eintrag]);
  profilSpeichern({ besucht: besucht });
  rueckblickAendern({ archiviert: true });
  kopfAendern({ status: 'vorbei' });
  melde('Im Archiv: ' + orte.join(', ') + '.');
}
KLICK.push(function (t) {
  if (t.dataset.ics) { var r = REISEN[zustand.reise]; if (r) speichereDatei('zenithora-' + (kurztitel(r.titel).toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-') || 'reise') + '.ics', icsReise(zustand.reise, r), 'text/calendar'); return true; }
  if (t.dataset.rbStern != null) {
    var p = P.personen[Number(t.dataset.rbStern)], w = Number(t.dataset.wert), alt = ((REISEN[zustand.reise].rueckblick || {}).sterne || {})[p];
    var st = {}; st[p] = alt === w ? 0 : w; rueckblickAendern({ sterne: st }); return true;
  }
  if (t.dataset.rbNochmal) { rueckblickAendern({ nochmal: t.dataset.rbNochmal }); return true; }
  if (t.dataset.rbArchiv) { insArchiv(); return true; }
  return false;
});
AENDERUNG.push(function (el, ev) {
  if (ev.type !== 'change') return false;
  if (el.id === 'rb-gut') { rueckblickAendern({ gut: el.value }); return true; }
  if (el.id === 'rb-weniger') { rueckblickAendern({ weniger: el.value }); return true; }
  return false;
});

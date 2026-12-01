/* Ferien: Jahresband mit den bayerischen Ferien und euren Reisen, darunter die Termine mit Hinweisen. */
var KURZ = { Weihnachtsferien: 'Weihnachten', 'Frühjahrsferien': 'Frühjahr', Osterferien: 'Ostern' };
var MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

function bandBereich() {
  var h = heuteIso();
  var start = h.slice(0, 8) + '01';
  var d = new Date(start + 'T12:00:00'); d.setMonth(d.getMonth() + 14);
  return { von: start, bis: isoVon(d), tage: tageZwischen(start, isoVon(d)) };
}
function bandLage(b, von, bis) {
  var a = Math.max(0, tageZwischen(b.von, von)), e = Math.min(b.tage, tageZwischen(b.von, bis) + 1);
  if (e <= 0 || a >= b.tage) return null;
  return { links: a / b.tage * 100, breite: Math.max(0.6, (e - a) / b.tage * 100) };
}
function jahresband() {
  var b = bandBereich();
  var monate = [], d = new Date(b.von + 'T12:00:00');
  while (isoVon(d) < b.bis) {
    var iso = isoVon(d), naechster = new Date(d); naechster.setMonth(d.getMonth() + 1);
    var l = bandLage(b, iso, plusTage(isoVon(naechster), -1));
    monate.push('<span class="monat' + (d.getMonth() === 0 ? ' jahr' : '') + '" style="left:' + l.links + '%;width:' + l.breite + '%">' +
      MONATE[d.getMonth()] + (d.getMonth() === 0 ? ' ' + d.getFullYear() : '') + '</span>');
    d = naechster;
  }
  var ferien = F.ferien.map(function (f) {
    var l = bandLage(b, f.von, f.bis); if (!l) return '';
    var tage = tageZwischen(f.von, f.bis) + 1;
    return '<button type="button" class="block' + (f.zeit ? ' reisezeit' : '') + '" style="left:' + l.links + '%;width:' + l.breite + '%"' +
      ' data-ferien-zeige="' + esc(f.id) + '" title="' + esc(f.name + ', ' + datum(f.von) + '–' + datumLang(f.bis) + ', ' + tage + (tage === 1 ? ' Tag' : ' Tage')) + '">' +
      (tage >= 4 ? '<span>' + esc(f.zeit ? ZEITEN[f.zeit] : (KURZ[f.name] || f.name)) + '</span>' : '') + '</button>';
  }).join('');
  var reisen = Object.keys(REISEN).filter(function (id) { return REISEN[id].von && REISEN[id].bis; }).map(function (id) {
    var r = REISEN[id], l = bandLage(b, r.von, r.bis); if (!l) return '';
    return '<button type="button" class="block reise s-' + esc(r.status) + '" style="left:' + l.links + '%;width:' + l.breite + '%" data-reise-oeffnen="' + esc(id) + '"' +
      ' title="' + esc(r.titel + ', ' + datum(r.von) + '–' + datumLang(r.bis)) + '"><span>' + esc(kurztitel(r.titel)) + '</span></button>';
  }).join('');
  var heute = bandLage(b, heuteIso(), heuteIso());
  return '<div class="band-rahmen"><div class="band"><div class="band-flaeche">' +
    '<div class="band-monate">' + monate.join('') + '</div>' +
    '<div class="band-spur"><span class="spur-name">Ferien</span>' + ferien + '</div>' +
    '<div class="band-spur"><span class="spur-name">Reisen</span>' + (reisen || '<span class="spur-leer">Noch keine Reise mit Datum</span>') + '</div>' +
    (heute ? '<span class="heute" style="left:' + heute.links + '%" title="heute"></span>' : '') +
    '</div></div></div>';
}
// Buchungshinweis: Faustregel aus der ersten To-do-Vorlage (Ferienwohnung buchen), Tage vor der Abreise; im Sommer früher.
function buchenBis(f) {
  var v = V.todos[0] || {}, tage = f.zeit === 'sommer' && v.tage_sommer ? v.tage_sommer : v.tage;
  return tage ? plusTage(f.reise_ab || f.von, -tage) : null;
}
function reiseZuFerien(fid) { return Object.keys(REISEN).filter(function (r) { return REISEN[r].ferien === fid; })[0] || null; }
function buchHinweis(f) {
  var bis = buchenBis(f), h = heuteIso(), rid = reiseZuFerien(f.id);
  if (!bis || f.von <= h) return '';
  if (rid && REISEN[rid].status === 'gebucht') return '<p class="buchen ok">Unterkunft gebucht (Reise „' + esc(kurztitel(REISEN[rid].titel)) + '“).</p>';
  var rest = tageZwischen(h, bis);
  var text = rest < 0 ? 'Unterkunft: Die Faustregel (bis ' + datumLang(bis) + ') ist vorbei, jetzt buchen, solange es noch Auswahl gibt.'
    : rest <= 30 ? 'Unterkunft jetzt buchen: am besten bis ' + datumLang(bis) + ' (noch ' + rest + (rest === 1 ? ' Tag' : ' Tage') + ').'
    : 'Unterkunft am besten buchen bis ' + datumLang(bis) + '.';
  return '<p class="buchen' + (rest <= 30 ? ' bald' : '') + '">' + esc(text) + '</p>';
}
function ferienReiseKnopf(f) {
  var rid = reiseZuFerien(f.id);
  if (rid) return '<button type="button" data-reise-oeffnen="' + esc(rid) + '">Zur Reise</button>';
  return S.schreiben ? '<button type="button" data-neue-reise="1" data-ferien="' + esc(f.id) + '">Reise anlegen</button>' : '';
}
ANSICHT.ferien = function () {
  var heute = heuteIso();
  var kommend = kommendeFerien();
  var liste = kommend.map(function (f) {
    var tage = tageZwischen(f.von, f.bis) + 1;
    var laeuft = f.von <= heute;
    var anzahl = f.zeit ? IDEEN.filter(function (i) { return i.zeiten.indexOf(f.zeit) >= 0; }).length : 0;
    if (!f.zeit) {
      return '<div class="termin-klein' + (zustand.ferienWahl === f.id ? ' gewaehlt' : '') + '" id="ferien-' + esc(f.id) + '"><span class="zahl">' + datum(f.von) + (tage > 1 ? '–' + datum(f.bis) : '') + f.bis.slice(2, 4) +
        '</span><b>' + esc(f.name) + '</b><span class="leise zahl">' + tage + (tage === 1 ? ' Tag' : ' Tage') + (laeuft ? ' · läuft' : '') + '</span>' +
        (tage >= 3 ? vorschlagKnopf(f) : '') + '</div>' + (tage >= 3 ? vorschlagBereich(f) : '');
    }
    return '<article class="termin-zeile' + (f.zeit ? ' reisezeit' : '') + (zustand.ferienWahl === f.id ? ' gewaehlt' : '') + '" id="ferien-' + esc(f.id) + '">' +
      '<div class="termin-datum zahl"><b>' + datum(f.von) + (tage > 1 ? '–' + datum(f.bis) : '') + '</b><span>' + f.bis.slice(0, 4) + ' · ' + tage + (tage === 1 ? ' Tag' : ' Tage') + '</span></div>' +
      '<div class="termin-text"><h3>' + esc(f.name) + (laeuft ? ' <span class="status s-gebucht">läuft</span>' : '') + '</h3>' +
      (f.reise_ab ? '<p class="leise">Ihr fahrt ab ' + wochentag(f.reise_ab) + ' ' + datumLang(f.reise_ab) + '.</p>' : '') +
      (f.hinweis ? '<p>' + esc(f.hinweis) + '</p>' : '') + buchHinweis(f) +
      (anzahl ? '' : '<p class="leise">Noch keine Ideen für diese Ferien. ' + (S.sample ? 'Claude kann Ziele vorschlagen, oder ihr legt die Reise direkt an.' : 'Ihr könnt die Reise direkt anlegen.') + '</p>') + '</div>' +
      '<div class="termin-knoepfe">' + (anzahl ? '<button type="button" class="knopf-haupt" data-zeit-ideen="' + f.zeit + '">' + anzahl + ' Ideen ansehen</button>' : '') +
      ferienReiseKnopf(f) + vorschlagKnopf(f) + '</div>' +
      '</article>' + vorschlagBereich(f);
  }).join('');
  $('ansicht-ferien').innerHTML =
    '<h2>Ferien</h2>' +
    '<p class="hinweis">Die bayerischen Schulferien der nächsten Monate, darunter eure Reisen. Ein Block führt zum Termin, eine Reise öffnet sie. ' + (S.sample ? 'Bei jedem Termin schlägt Claude auf Wunsch neue Ziele vor. ' : '') + 'Der Buchungshinweis ist eine Faustregel für Ferienwohnungen, keine Auskunft der Vermieter.</p>' +
    jahresband() +
    '<div class="legende"><span><i class="l-reisezeit"></i>Reisezeit (Ferien ab drei Tagen)</span><span><i class="l-ferien"></i>andere Ferien und freie Tage</span>' +
    '<span><i class="l-geplant"></i>eure Reisen</span></div>' +
    '<div class="termine">' + (liste || '<div class="leer">Keine Ferientermine mehr hinterlegt. Neue Termine gehören in src/daten/ferien.json.</div>') + '</div>' +
    '<p class="hinweis">Quelle: ' + esc(F.quelle) + '</p>';
};
KLICK.push(function (t) {
  if (t.dataset.zeitIdeen) {
    zustand.sicht = 'ideen'; zustand.zeit = t.dataset.zeitIdeen; merkAnsicht(); render(); window.scrollTo(0, 0); return true;
  }
  if (t.dataset.ferienZeige) {
    zustand.ferienWahl = t.dataset.ferienZeige; render();
    var el = $('ferien-' + t.dataset.ferienZeige); if (el) el.scrollIntoView({ block: 'center' });
    return true;
  }
  return false;
});

/* Filter, Ideenkarten, Abstimmung, Merkliste und Einfälle. */
function kommendeFerien() { var h = heuteIso(); return F.ferien.filter(function (f) { return f.bis >= h; }); }
// Ferien für eine Idee: die erste ihrer Reisezeiten (in der Reihenfolge der Idee), für die noch Ferien kommen.
function ferienFuer(zeiten) {
  var k = kommendeFerien();
  for (var i = 0; i < zeiten.length; i++) {
    var f = k.filter(function (x) { return x.zeit === zeiten[i]; })[0];
    if (f) return f;
  }
  return null;
}

function chips(el, map, aktiv, typ) {
  el.innerHTML = Object.keys(map).map(function (k) {
    var an = typeof aktiv === 'function' ? aktiv(k) : aktiv === k;
    return '<button type="button" class="chip" data-' + typ + '="' + k + '" aria-pressed="' + an + '">' + esc(map[k]) + '</button>';
  }).join('');
}
function renderFilter() {
  var mitIdeen = {};
  Object.keys(ZEITEN).forEach(function (z) { if (z === zustand.zeit || IDEEN.some(function (i) { return i.zeiten.indexOf(z) >= 0; })) mitIdeen[z] = ZEITEN[z]; });
  chips($('f-zeit'), mitIdeen, zustand.zeit, 'zeit');
  chips($('f-arten'), ARTEN, function (k) { return !!zustand.arten[k]; }, 'art');
  chips($('f-anreise'), ANREISE, zustand.anreise, 'anreise');
  $('f-fahrt').value = zustand.maxFahrt;
  $('f-fahrt-wert').textContent = zustand.maxFahrt >= 8 ? 'egal' : 'bis ' + stunden(zustand.maxFahrt);
  $('f-sort').value = zustand.sort;
  if ($('f-suche').value !== zustand.suche) $('f-suche').value = zustand.suche;
  var n = (zustand.suche.trim() ? 1 : 0) + (zustand.zeit ? 1 : 0) + Object.keys(zustand.arten).length + (zustand.anreise ? 1 : 0) + (zustand.maxFahrt < 8 ? 1 : 0);
  $('filter-zahl').textContent = n ? n + ' aktiv' : '';
  $('filter-weg').hidden = !n;
}

/* Stimmen: STIMMEN[person] = { werte: {idee: 1|-1}, sterne: {idee: true} } */
function bilanz(id) {
  var dafuer = [], dagegen = [], sterne = [];
  Object.keys(STIMMEN).forEach(function (pid) {
    var s = STIMMEN[pid] || {};
    var w = s.werte && s.werte[id];
    if (w === 1) dafuer.push(pid); else if (w === -1) dagegen.push(pid);
    if (s.sterne && s.sterne[id]) sterne.push(pid);
  });
  return { dafuer: dafuer, dagegen: dagegen, sterne: sterne, punkte: dafuer.length * 2 - dagegen.length * 2 + sterne.length };
}
function meine() {
  var s = kopie(STIMMEN[S.ich]) || {};
  s.werte = s.werte || {}; s.sterne = s.sterne || {};
  return s;
}
function stimme(id, was) {
  if (!S.schreiben) return;
  var s = meine();
  if (was === 'stern') { if (s.sterne[id]) delete s.sterne[id]; else s.sterne[id] = true; }
  else { var w = was === 'dafuer' ? 1 : -1; if (s.werte[id] === w) delete s.werte[id]; else s.werte[id] = w; }
  STIMMEN[S.ich] = s;
  render();
  setze('stimmen', S.ich, s);
}

function passt(i) {
  if (zustand.zeit && i.zeiten.indexOf(zustand.zeit) < 0) return false;
  var arten = Object.keys(zustand.arten);
  if (arten.length && !arten.some(function (a) { return i.arten.indexOf(a) >= 0; })) return false;
  if (zustand.anreise && i.anreise.indexOf(zustand.anreise) < 0) return false;
  var fz = fahrt(i).h;
  if (zustand.maxFahrt < 8 && fz != null && fz > zustand.maxFahrt) return false;
  if (!zustand.besuchteZeigen && besuchtTreffer(i)) return false;
  return passtSuche(i);
}
// Was euch gefallen hat: aus den Rückblicken je Art ein Wert (Nochmal ja +1, vielleicht +0,3, nein −1)
function artVorlieben() {
  var w = {};
  Object.keys(REISEN).forEach(function (id) {
    var r = REISEN[id], rb = r.rueckblick, idee = r.ideeId && IDEE[r.ideeId];
    if (!rb || !rb.nochmal || !idee) return;
    var v = { ja: 1, vielleicht: 0.3, nein: -1 }[rb.nochmal] || 0;
    idee.arten.forEach(function (a) { w[a] = (w[a] || 0) + v; });
  });
  return w;
}
function wert(i) {
  var b = bilanz(i.id), av = artVorlieben(), lern = 0;
  i.arten.forEach(function (a) { lern += av[a] || 0; });
  return b.punkte * 3 + (3 - i.trubel) * 1.5 + (3 - i.kosten) * 0.5 - (fahrt(i).h || 3) * 0.2 + lern / i.arten.length * 1.2;
}
function sortiert(liste) {
  var f = {
    passend: function (a, b) { return wert(b) - wert(a); },
    stimmen: function (a, b) { return bilanz(b.id).punkte - bilanz(a.id).punkte || wert(b) - wert(a); },
    fahrt: function (a, b) { return (fahrt(a).h || 99) - (fahrt(b).h || 99); },
    ruhig: function (a, b) { return a.trubel - b.trubel || wert(b) - wert(a); }
  }[zustand.sort];
  return liste.slice().sort(f);
}
// Klima je Monat (falls gebaut): die Monate der Reisezeiten der Idee
var ZEIT_MONATE = { weihnachten: [12, 1], fasching: [2], ostern: [3, 4], pfingsten: [5, 6], sommer: [8, 9], allerheiligen: [11] };
var MONAT_LANG = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
function klimaBlock(i) {
  var k = KLIMA && KLIMA.orte && KLIMA.orte[i.id];
  if (!k || !k.monate) return '';
  var monate = [];
  i.zeiten.forEach(function (z) { (ZEIT_MONATE[z] || []).forEach(function (m) { if (monate.indexOf(m) < 0) monate.push(m); }); });
  if (!monate.length) monate = [5, 6, 7, 8, 9, 10];
  monate.sort(function (a, b) { return a - b; });
  var zeilen = monate.filter(function (m) { return k.monate[m - 1]; }).map(function (m) {
    var w = k.monate[m - 1];
    return '<tr><th scope="row">' + MONAT_LANG[m - 1] + '</th><td class="zahl">' + String(w[0]).replace('.', ',') + ' °C</td><td class="zahl">' +
      String(w[1]).replace('.', ',') + ' °C</td><td class="zahl">' + String(w[2]).replace('.', ',') + '</td></tr>';
  }).join('');
  if (!zeilen) return '';
  return '<table class="klima"><caption>Klima am Ziel' + (k.hoehe_m != null ? ' (Rasterpunkt ' + k.hoehe_m + ' m)' : '') + '</caption>' +
    '<thead><tr><th scope="col">Monat</th><th scope="col">Tag</th><th scope="col">Nacht</th><th scope="col">Regentage</th></tr></thead><tbody>' + zeilen + '</tbody></table>' +
    '<p class="hinweis">Mittel ' + esc(KLIMA.zeitraum[0].slice(0, 4)) + '–' + esc(KLIMA.zeitraum[1].slice(0, 4)) + ' aus Rasterdaten (ERA5 über Open-Meteo, CC BY 4.0); in Bergtälern ungenau. Kein Wetterbericht.</p>';
}
function reiseZuIdee(id) {
  return Object.keys(REISEN).filter(function (r) { return REISEN[r].ideeId === id; })[0] || null;
}
function karte(i) {
  var b = bilanz(i.id), s = meine();
  var stationen = (i.stationen || []).map(function (st) {
    return '<li><span class="n">' + esc(st.ort) + (st.naechte ? ' <span class="zahl">' + st.naechte + ' N.</span>' : '') + '</span><span>' + esc(st.warum || '') + '</span></li>';
  }).join('');
  var wer = [];
  if (b.dafuer.length) wer.push('dafür: ' + b.dafuer.map(name).join(', '));
  if (b.dagegen.length) wer.push('lieber nicht: ' + b.dagegen.map(name).join(', '));
  if (b.sterne.length) wer.push(b.sterne.length + (b.sterne.length === 1 ? ' Kinderstern' : ' Kindersterne'));
  var dis = S.schreiben ? '' : ' disabled';
  var fz = fahrt(i);
  var schild = fz.h != null
    ? '<div class="schild" title="Autofahrt ab ' + esc(P.wohnort) + (fz.geschaetzt ? ', grob geschätzt aus der Luftlinie' : ', ohne Stau') + '"><b class="zahl">' + (fz.geschaetzt ? '≈ ' : '') + stunden(fz.h) + '</b><span>ab ' + esc(P.wohnort) + '</span></div>'
    : '<div class="schild"><b>' + esc(ANREISE[i.anreise[0]] || '') + '</b><span>Anreise</span></div>';
  var rid = reiseZuIdee(i.id), schonDa = besuchtTreffer(i);
  var hl = i.highlights.slice(0, 3), mehrHl = i.highlights.slice(3);
  return '<article class="karte" id="idee-' + esc(i.id) + '">' + motiv(i) +
    '<div class="karte-inhalt">' +
    '<div class="karte-kopf"><div><h3>' + esc(i.titel) + '</h3><div class="region">' + esc(i.region) + ', ' + esc(LAND[i.land] || i.land) +
    ' · ' + esc(i.dauer || '') + '</div></div>' + schild + '</div>' +
    '<div class="marken">' +
    i.zeiten.map(function (z) { return '<span class="marke">' + esc(ZEITEN[z] || z) + '</span>'; }).join('') +
    '<span class="marke t' + i.trubel + '">' + TRUBEL[i.trubel] + '</span>' +
    '<span class="marke">' + KOSTEN[i.kosten] + '</span>' +
    '</div>' +
    (schonDa ? '<p class="schon-da">Da wart ihr schon: ' + esc(schonDa) + '</p>' : '') +
    '<p class="passt">' + esc(i.passt_weil) + '</p>' +
    '<ul class="highlights">' + hl.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' +
    '<details class="mehr"><summary>Mehr: Stationen, Hinweise, Quellen</summary>' +
    (mehrHl.length ? '<ul class="highlights">' + mehrHl.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' : '') +
    (stationen ? '<ul class="stationen">' + stationen + '</ul>' : '') +
    (i.zwischenstopp ? '<p class="hinweis">Zwischenstopp: ' + esc(i.zwischenstopp) + '</p>' : '') +
    '<p class="leise">Anreise: ' + i.anreise.map(function (x) { return esc(ANREISE[x] || x); }).join(', ') + '</p>' + anreiseZeile(i) +
    '<p>' + esc(i.hinweise) + '</p>' + klimaBlock(i) +
    (i.koord ? '<p class="knoepfe"><a class="knopf-link gug" href="' + gugLink(i.koord, i.titel) + '" target="_blank" rel="noopener">Touren in Gipfel &amp; Gasse</a>' +
      '<a class="knopf-link" href="' + osmLink(i.koord, 11) + '" target="_blank" rel="noopener">OpenStreetMap</a></p>' : '') +
    '<ul class="quellen">' + i.quellen.map(function (q) { return '<li><a href="' + esc(q.url) + '" target="_blank" rel="noopener">' + esc(q.titel) + '</a></li>'; }).join('') + '</ul>' +
    (i.geprueft === 'websuche' ? '<p class="hinweis">Angaben über die Websuche geprüft. Öffnungszeiten und Preise vor der Buchung beim Betreiber nachsehen.</p>' : '') +
    '</details>' +
    '<div class="stimme">' +
    '<button type="button" class="dafuer" data-stimme="dafuer" data-id="' + esc(i.id) + '" aria-pressed="' + (s.werte[i.id] === 1) + '"' + dis + '>Dafür</button>' +
    '<button type="button" class="dagegen" data-stimme="dagegen" data-id="' + esc(i.id) + '" aria-pressed="' + (s.werte[i.id] === -1) + '"' + dis + '>Lieber nicht</button>' +
    '<button type="button" class="stern" data-stimme="stern" data-id="' + esc(i.id) + '" aria-pressed="' + !!s.sterne[i.id] + '"' + dis + ' title="Für die Tochter: gefällt mir">Kinderstern</button>' +
    (rid ? '<button type="button" class="planen" data-reise-oeffnen="' + esc(rid) + '">Zur Reise</button>'
      : '<button type="button" class="planen" data-planen="' + esc(i.id) + '"' + dis + '>Als Reise planen</button>') +
    '</div>' + (wer.length ? '<p class="wer">' + esc(wer.join(' · ')) + '</p>' : '') +
    '</div></article>';
}
// Ansicht für die Tochter: große Bilder, kurze Stichworte (Höhepunkte bis zum ersten Doppelpunkt), nur der Kinderstern. Gefiltert wird nicht, schon Besuchtes fehlt.
function kinderKarte(i) {
  var an = !!meine().sterne[i.id];
  return '<article class="kind-karte' + (an ? ' an' : '') + '" id="idee-' + esc(i.id) + '">' + motiv(i) +
    '<div class="kind-inhalt"><h3>' + esc(kurztitel(i.titel)) + '</h3>' +
    '<ul>' + i.highlights.slice(0, 3).map(function (h) { return '<li>' + esc(h.split(/[:(;]/)[0].trim()) + '</li>'; }).join('') + '</ul>' +
    '<button type="button" class="kind-stern" data-stimme="stern" data-id="' + esc(i.id) + '" aria-pressed="' + an + '"' + (S.schreiben ? '' : ' disabled') + '>' +
    '<span aria-hidden="true">★</span> ' + (an ? 'Gefällt mir!' : 'Gefällt mir?') + '</button></div></article>';
}
function kinderAnsicht() {
  var liste = IDEEN.filter(function (i) { return !besuchtTreffer(i); });
  var n = liste.filter(function (i) { return meine().sterne[i.id]; }).length;
  $('filter-klappe').hidden = true;
  $('treffer').innerHTML = '<span class="kind-kopf"><b>Wohin möchtest du?</b> Tippe auf den Stern, wenn dir etwas gefällt.' +
    (n ? ' Du hast ' + n + (n === 1 ? ' Stern' : ' Sterne') + ' vergeben.' : '') + '</span> <button type="button" class="link" data-kind="aus">Zurück zur Ansicht für Erwachsene</button>';
  $('raster').className = 'raster kind';
  $('raster').innerHTML = liste.map(kinderKarte).join('');
}
ANSICHT.ideen = function () {
  document.querySelector('.suche').hidden = zustand.kind;
  if (zustand.kind) { kinderAnsicht(); return; }
  $('filter-klappe').hidden = false;
  $('raster').className = 'raster';
  renderFilter();
  var liste = sortiert(IDEEN.filter(passt));
  var besucht = IDEEN.filter(function (i) { return besuchtTreffer(i); }).length;
  $('treffer').innerHTML = esc(liste.length + ' von ' + IDEEN.length + ' Ideen' + (zustand.zeit ? ' für ' + ZEITEN[zustand.zeit] : '')) +
    (besucht ? ' · <button type="button" class="link" data-besuchte="1">' + (zustand.besuchteZeigen ? 'schon Besuchte wieder ausblenden' : besucht + ' schon besucht, ausgeblendet: zeigen') + '</button>' : '') +
    ' · <button type="button" class="link" data-kind="an">Ansicht für Kinder</button>';
  $('raster').innerHTML = liste.length ? liste.map(karte).join('')
    : '<div class="leer">Keine Idee passt zu diesen Filtern' + (zustand.suche.trim() ? ' und der Suche „' + esc(zustand.suche.trim()) + '“' : '') + '. Lockert die Fahrzeit, nehmt eine Art heraus oder sucht anders.</div>';
};

ANSICHT.merkliste = function () {
  var liste = IDEEN.map(function (i) { return { i: i, b: bilanz(i.id) }; })
    .filter(function (x) { return x.b.dafuer.length || x.b.sterne.length; })
    .sort(function (a, b) { return b.b.punkte - a.b.punkte; });
  $('merk-hinweis').textContent = (S.art === 'db' || S.art === 'supabase')
    ? 'Alle in der Familie sehen dieselben Stimmen. Dafür zählt 2 Punkte, Lieber nicht minus 2, ein Kinderstern 1.'
    : 'Die Stimmen liegen nur in diesem Browser. Auf claude.ai geöffnet seht ihr beide dieselben Stimmen.';
  $('merkliste').innerHTML = liste.length ? liste.map(function (x) {
    var wer = x.b.dafuer.map(name).join(', ');
    var rid = reiseZuIdee(x.i.id);
    return '<div class="zeile"><span class="punkte zahl">' + x.b.punkte + '</span><div><b>' + esc(x.i.titel) + '</b><div class="leise">' +
      (wer ? 'dafür: ' + esc(wer) : '') + (x.b.sterne.length ? (wer ? ' · ' : '') + x.b.sterne.length + ' Kinderstern' + (x.b.sterne.length > 1 ? 'e' : '') : '') +
      (x.b.dagegen.length ? ' · lieber nicht: ' + esc(x.b.dagegen.map(name).join(', ')) : '') +
      '</div></div><div class="knoepfe"><button type="button" data-zeige="' + esc(x.i.id) + '">Ansehen</button>' +
      (rid ? '<button type="button" data-reise-oeffnen="' + esc(rid) + '">Zur Reise</button>'
        : '<button type="button" data-planen="' + esc(x.i.id) + '"' + (S.schreiben ? '' : ' disabled') + '>Als Reise planen</button>') +
      '</div></div>';
  }).join('') : '<div class="leer">Noch nichts gemerkt. Bei den Ideen auf „Dafür“ oder „Kinderstern“ tippen, dann steht die Idee hier.</div>';
  var ef = Object.keys(EINFAELLE).map(function (k) { return EINFAELLE[k]; }).sort(function (a, b) { return String(b.am).localeCompare(String(a.am)); });
  $('einfaelle').innerHTML = ef.map(function (e) {
    var link = (/^https:\/\//.test(e.link || '') ? ' · <a href="' + esc(e.link) + '" target="_blank" rel="noopener">Link</a>' : '') +
      (e.koord ? ' · <a href="' + osmLink(e.koord, 13) + '" target="_blank" rel="noopener">Karte</a> · <a class="gug" href="' + gugLink(e.koord, e.titel) + '" target="_blank" rel="noopener">Gipfel &amp; Gasse</a>' : '') +
      (e.quelle === 'gipfelundgasse' ? ' · <span class="marke">aus Gipfel &amp; Gasse</span>' : '');
    return '<div class="zeile"><span class="punkte">' + (e.claude ? '<span class="funke" title="Vorschlag von Claude">✦</span>' : '·') + '</span><div><b>' + esc(e.titel) + '</b>' +
      (e.claude ? ' <span class="marke">von Claude, ungeprüft</span>' : '') + '<div class="leise">' + esc(e.notiz || '') + link +
      '</div></div><span class="leise zahl">' + esc(e.am ? datum(String(e.am).slice(0, 10)) : '') + '</span></div>';
  }).join('');
  Array.prototype.forEach.call($('einfall-form').elements, function (el) { el.disabled = !S.schreiben; });
};

function zeigeIdee(id) {
  zustand.sicht = 'ideen'; zustand.kind = false; zustand.suche = ''; zustand.zeit = null; zustand.arten = {}; zustand.anreise = null; zustand.maxFahrt = 8;
  render();
  var k = $('idee-' + id); if (k) k.scrollIntoView({ block: 'start' });
}

KLICK.push(function (t) {
  if (t.dataset.stimme) { stimme(t.dataset.id, t.dataset.stimme); return true; }
  if (t.dataset.zeige) { zeigeIdee(t.dataset.zeige); return true; }
  if (t.dataset.zeit) { zustand.zeit = zustand.zeit === t.dataset.zeit ? null : t.dataset.zeit; render(); return true; }
  if (t.dataset.kind) { zustand.kind = t.dataset.kind === 'an'; render(); window.scrollTo(0, 0); return true; }
  if (t.dataset.besuchte) { zustand.besuchteZeigen = !zustand.besuchteZeigen; render(); return true; }
  if (t.id === 'filter-weg') { zustand.suche = ''; zustand.zeit = null; zustand.arten = {}; zustand.anreise = null; zustand.maxFahrt = 8; render(); return true; }
  if (t.dataset.art) { if (zustand.arten[t.dataset.art]) delete zustand.arten[t.dataset.art]; else zustand.arten[t.dataset.art] = true; render(); return true; }
  if (t.dataset.anreise) { zustand.anreise = zustand.anreise === t.dataset.anreise ? null : t.dataset.anreise; render(); return true; }
  return false;
});
AENDERUNG.push(function (el, ev) {
  if (el.id === 'f-fahrt' && ev.type === 'input') { zustand.maxFahrt = Number(el.value); render(); return true; }
  if (el.id === 'f-sort' && ev.type === 'change') { zustand.sort = el.value; merkAnsicht(); render(); return true; }
  return false;
});
SENDEN.push(function (form) {
  if (form.id !== 'einfall-form') return false;
  var e = { titel: $('e-titel').value.trim(), notiz: $('e-notiz').value.trim(), link: $('e-link').value.trim(), am: new Date().toISOString(), von: S.ich };
  if (!e.titel) return true;
  setze('einfaelle', neueId('e'), e).then(function () {
    $('e-titel').value = ''; $('e-notiz').value = ''; $('e-link').value = ''; $('e-status').textContent = 'Gespeichert.';
  });
  return true;
});

/* Vorschläge von Claude je Ferien: Claude schlägt auf claude.ai (Fähigkeit sample) neue Ziele für einen Ferientermin vor.
   Claude sieht nur, was hier mitgeschickt wird, und sucht nicht im Netz: Die Vorschläge sind ungeprüfte Einfälle.
   Gespeichert je Ferientermin in der Sammlung `vorschlaege` (Dokument = Ferien-ID), für alle sichtbar. */
var VORSCHLAEGE = {};
var vs = { laeuft: null, fehler: {}, ctl: null };
var SAISON = { 0: 'Winter', 1: 'Winter', 2: 'Spätwinter', 3: 'Frühling', 4: 'Frühling', 5: 'Frühsommer', 6: 'Sommer', 7: 'Sommer', 8: 'Spätsommer', 9: 'Herbst', 10: 'Spätherbst', 11: 'Winter' };

function vorschlagPrompt(f, wunsch) {
  var tage = tageZwischen(f.von, f.bis) + 1, alt = VORSCHLAEGE[f.id];
  var gemerkt = IDEEN.filter(function (i) { return bilanz(i.id).punkte > 0; }).map(function (i) { return i.titel; });
  var abgelehnt = IDEEN.filter(function (i) { return bilanz(i.id).punkte < 0; }).map(function (i) { return i.titel; });
  var daten = {
    ferien: { name: f.name, von: f.von, bis: f.bis, tage: tage, jahreszeit: SAISON[new Date(f.von + 'T12:00:00').getMonth()], frueheste_abreise: f.reise_ab || f.von, hinweis: f.hinweis || '' },
    familie: { wer: P.familie, wohnort: P.wohnort, mag: P.mag, rahmen: P.rahmen, max_fahrzeit_h: P.max_fahrzeit_h },
    vorlieben_aus_rueckblicken: artVorlieben(),
    gefallen: gemerkt, eher_nicht: abgelehnt,
    schon_da_gewesen: (P.besucht || []).reduce(function (a, b) { return a.concat(b.orte || []); }, []),
    meiden: P.sperrwoerter || [],
    schon_in_der_sammlung: IDEEN.map(function (i) { return i.titel + ' (' + i.region + ')'; }),
    schon_vorgeschlagen: alt && alt.ideen ? alt.ideen.map(function (i) { return i.titel; }) : [],
    wuensche: wunsch || ''
  };
  return 'Du bist Reiseberater für eine Familie und schlägst neue Ziele für einen Ferientermin vor. Schreibe auf Deutsch, warm und konkret.\n' +
    'Regeln:\n' +
    '- Genau 4 Vorschläge, verschieden in Art und Richtung. Nur echte Orte, die du sicher kennst; nichts aus "schon_in_der_sammlung", "schon_da_gewesen", "schon_vorgeschlagen" und nichts mit einem Wort aus "meiden".\n' +
    '- Passend zur Jahreszeit und Länge der Ferien (' + tage + ' Tage) und zum Rahmen der Familie (Fahrzeit, Kind, Unterkunft). Was ihnen gefallen hat, zählt mehr; "eher_nicht" meiden.\n' +
    '- Erfinde keine Öffnungszeiten, Preise, Adressen oder Termine. Was vor einer Buchung zu prüfen ist, schreibst du als kurze Frage in "nachsehen".\n' +
    '- "koord" ist [Breite, Länge] des Hauptorts mit zwei Nachkommastellen; "land" ist der zweistellige Ländercode; "arten" nur aus: ' + Object.keys(ARTEN).join(', ') + '; "anreise" aus: auto, bahn, flug.\n' +
    '- "fahrzeit_h" grob ab dem Wohnort mit dem Auto (bei Flug: Flugzeit plus Wege).\n' +
    'Antworte NUR mit JSON ohne Erklärung davor oder danach, in diesem Schema:\n' +
    '{"ideen":[{"titel":"kurzer Name","region":"Region","land":"AT","koord":[47.1,11.2],"arten":["see"],"anreise":"auto","fahrzeit_h":3.5,"dauer":"z. B. 5–7 Tage","warum":"1–2 Sätze, warum es zu euch und zu diesen Ferien passt","highlights":["…","…","…"],"nachsehen":["…"]}]}\n\n' +
    'Daten:\n' + JSON.stringify(daten);
}
function kurzText(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max); }
function vorschlaegeAus(roh) {
  var a = roh.indexOf('{'), b = roh.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('kein JSON');
  var o = JSON.parse(roh.slice(a, b + 1));
  if (!o || !Array.isArray(o.ideen) || !o.ideen.length) throw new Error('keine Ideen');
  return o.ideen.slice(0, 6).map(function (i) {
    var k = Array.isArray(i.koord) && i.koord.length === 2 ? [Number(i.koord[0]), Number(i.koord[1])] : null;
    if (k && !(Math.abs(k[0]) <= 90 && Math.abs(k[1]) <= 180 && isFinite(k[0]) && isFinite(k[1]))) k = null;
    var fz = Number(i.fahrzeit_h);
    return {
      id: neueId('v'), titel: kurzText(i.titel, 80) || 'Ohne Namen', region: kurzText(i.region, 80),
      land: /^[A-Z]{2}$/.test(String(i.land || '').toUpperCase()) ? String(i.land).toUpperCase() : '',
      koord: k ? [Math.round(k[0] * 100) / 100, Math.round(k[1] * 100) / 100] : null,
      arten: (Array.isArray(i.arten) ? i.arten : []).map(String).filter(function (x) { return ARTEN[x]; }).slice(0, 4),
      anreise: ANREISE[i.anreise] ? i.anreise : '', fahrzeit_h: fz > 0 && fz < 30 ? Math.round(fz * 2) / 2 : null,
      dauer: kurzText(i.dauer, 40), warum: kurzText(i.warum, 400),
      highlights: (Array.isArray(i.highlights) ? i.highlights : []).slice(0, 5).map(function (h) { return kurzText(h, 200); }).filter(Boolean),
      nachsehen: (Array.isArray(i.nachsehen) ? i.nachsehen : []).slice(0, 4).map(function (h) { return kurzText(h, 200); }).filter(Boolean)
    };
  });
}
function vorschlagHolen(fid) {
  var f = F.ferien.filter(function (x) { return x.id === fid; })[0];
  if (!S.sample || !f || vs.laeuft) return;
  var wunsch = ($('vw-' + fid) && $('vw-' + fid).value.trim()) || '';
  vs = { laeuft: fid, fehler: {}, ctl: new AbortController() };
  render();
  S.sample(vorschlagPrompt(f, wunsch), {
    signal: vs.ctl.signal, modelTier: 'default', cache: false,
    onText: function (e) { var z = $('vf-' + fid); if (z) z.textContent = 'Claude schreibt … ' + e.text.length + ' Zeichen'; }
  }).then(function (res) {
    var ideen = vorschlaegeAus(res.text);
    var doc = { ferien: fid, erstellt: new Date().toISOString(), wunsch: wunsch, von: S.ich, ideen: ideen };
    VORSCHLAEGE[fid] = doc;
    vs = { laeuft: null, fehler: {}, ctl: null };
    setze('vorschlaege', fid, doc);
    render();
  }, function (e) {
    vs = { laeuft: null, fehler: {}, ctl: null };
    vs.fehler[fid] = FEHLERTEXT[e && e.code] || 'Die Vorschläge haben nicht geklappt. Noch einmal versuchen.';
    render();
  }).catch(function () {
    vs = { laeuft: null, fehler: {}, ctl: null };
    vs.fehler[fid] = 'Claude hat keine lesbaren Vorschläge geliefert. Noch einmal versuchen.';
    render();
  });
}
function vorschlagKarte(fid, v) {
  var fz = v.fahrzeit_h != null ? (v.anreise === 'flug' ? '≈ ' + stunden(v.fahrzeit_h) + ' mit Flug' : '≈ ' + stunden(v.fahrzeit_h) + ' Fahrt') : '';
  var unter = [v.region, LAND[v.land] || v.land, v.dauer, fz].filter(Boolean).map(esc).join(' · ');
  return '<article class="vorschlag' + (v.gemerkt ? ' gemerkt' : '') + '" id="vs-' + esc(v.id) + '">' +
    '<div class="vorschlag-kopf"><h4>' + esc(v.titel) + '</h4>' +
    (v.arten.length ? '<span class="vorschlag-arten">' + v.arten.map(function (a) { return '<span class="marke">' + esc(ARTEN[a]) + '</span>'; }).join('') + '</span>' : '') + '</div>' +
    (unter ? '<p class="leise">' + unter + '</p>' : '') +
    (v.warum ? '<p>' + esc(v.warum) + '</p>' : '') +
    (v.highlights.length ? '<ul class="highlights">' + v.highlights.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' : '') +
    (v.nachsehen.length ? '<p class="leise klein"><b>Nachsehen:</b> ' + v.nachsehen.map(esc).join(' · ') + '</p>' : '') +
    '<div class="knoepfe">' +
    (v.gemerkt ? '<span class="status s-gebucht">bei den Einfällen</span>'
      : '<button type="button" data-vs-merken="' + esc(v.id) + '" data-vs-ferien="' + esc(fid) + '"' + (S.schreiben ? '' : ' disabled') + '>Als Einfall merken</button>') +
    '<button type="button" data-vs-weg="' + esc(v.id) + '" data-vs-ferien="' + esc(fid) + '"' + (S.schreiben ? '' : ' disabled') + '>Verwerfen</button>' +
    (v.koord ? '<a class="knopf-link" href="' + osmLink(v.koord, 11) + '" target="_blank" rel="noopener">OpenStreetMap</a>' +
      '<a class="knopf-link gug" href="' + gugLink(v.koord, v.titel) + '" target="_blank" rel="noopener">Gipfel &amp; Gasse</a>' : '') +
    '</div></article>';
}
// Knopf in der Zeile eines Ferientermins
function vorschlagKnopf(f) {
  var d = VORSCHLAEGE[f.id], n = d && d.ideen ? d.ideen.length : 0;
  if (!S.sample && !n) return '';
  var offen = zustand.vorschlagOffen === f.id;
  return '<button type="button" class="vorschlag-knopf" data-vs-offen="' + esc(f.id) + '" aria-expanded="' + offen + '">' +
    '<span class="funke" aria-hidden="true">✦</span>' + (n ? n + ' Vorschläge von Claude' : 'Ideen von Claude') + '</button>';
}
// Bereich unter dem Termin: Wunschfeld, Fortschritt, Vorschläge
function vorschlagBereich(f) {
  if (zustand.vorschlagOffen !== f.id) return '';
  var d = VORSCHLAEGE[f.id], laeuft = vs.laeuft === f.id;
  var kopf = S.sample
    ? '<form class="felder vorschlag-form" data-vs-form="' + esc(f.id) + '"><label for="vw-' + esc(f.id) + '">Wünsche (optional)</label>' +
      '<input id="vw-' + esc(f.id) + '" maxlength="300" placeholder="z. B. mit Bahn, eher Berge, höchstens 4 Stunden, Therme dabei" value="' + esc((d && d.wunsch) || '') + '">' +
      (laeuft ? '<p id="vf-' + esc(f.id) + '" class="hinweis" aria-live="polite">Claude denkt nach … das dauert meist eine halbe Minute.</p><button type="button" data-vs-stopp="1">Stopp</button>'
        : '<button type="submit" class="haupt"' + (vs.laeuft || !S.schreiben ? ' disabled' : '') + '>' + (d ? 'Neue Vorschläge' : 'Vorschläge holen') + '</button>') +
      (vs.fehler[f.id] ? '<p class="rot">' + esc(vs.fehler[f.id]) + '</p>' : '') + '</form>'
    : '<p class="hinweis">Neue Vorschläge schreibt Claude. Das geht nur, wenn Zenithora auf claude.ai geöffnet ist.</p>';
  var liste = d && d.ideen && d.ideen.length
    ? '<p class="hinweis">Vorschläge von Claude vom ' + datumLang(String(d.erstellt).slice(0, 10)) + ', nicht geprüft: Claude hat dafür nicht im Netz gesucht. ' +
      'Was gefällt, als Einfall merken; daraus wird nach einer Recherche eine Idee mit Quellen.</p>' +
      '<div class="vorschlaege">' + d.ideen.map(function (v) { return vorschlagKarte(f.id, v); }).join('') + '</div>'
    : (S.sample ? '<div class="leer">Claude kennt euer Profil, eure Merkliste und was ihr schon gesehen habt, und schlägt dazu vier neue Ziele für ' + esc(f.name) + ' vor.</div>' : '');
  return '<div class="vorschlag-bereich" id="vb-' + esc(f.id) + '">' + kopf + liste + '</div>';
}
function vorschlagAendern(fid, fn) {
  var d = kopie(VORSCHLAEGE[fid]); if (!d) return;
  d.ideen = fn(d.ideen || []);
  VORSCHLAEGE[fid] = d;
  setze('vorschlaege', fid, d);
  render();
}
KLICK.push(function (t) {
  if (t.dataset.vsOffen) { zustand.vorschlagOffen = zustand.vorschlagOffen === t.dataset.vsOffen ? null : t.dataset.vsOffen; render(); return true; }
  if (t.dataset.vsStopp) { if (vs.ctl) vs.ctl.abort(); return true; }
  if (t.dataset.vsWeg) {
    var id = t.dataset.vsWeg;
    vorschlagAendern(t.dataset.vsFerien, function (l) { return l.filter(function (v) { return v.id !== id; }); });
    return true;
  }
  if (t.dataset.vsMerken) {
    var fid = t.dataset.vsFerien, vid = t.dataset.vsMerken, d = VORSCHLAEGE[fid];
    var v = d && (d.ideen || []).filter(function (x) { return x.id === vid; })[0];
    var f = F.ferien.filter(function (x) { return x.id === fid; })[0];
    if (!v) return true;
    setze('einfaelle', neueId('e'), {
      titel: v.titel, notiz: [v.region, v.warum, 'Vorschlag von Claude für ' + (f ? f.name + ' ' + f.von.slice(0, 4) : 'die Ferien') + ', ungeprüft.'].filter(Boolean).join(' – '),
      link: v.koord ? osmLink(v.koord, 11) : '', am: new Date().toISOString(), von: S.ich, claude: true, ferien: fid, koord: v.koord || null
    });
    vorschlagAendern(fid, function (l) { return l.map(function (x) { return x.id === vid ? Object.assign({}, x, { gemerkt: true }) : x; }); });
    melde('Bei den Einfällen in der Merkliste gespeichert.');
    return true;
  }
  return false;
});
SENDEN.push(function (form) {
  if (!form.dataset.vsForm) return false;
  vorschlagHolen(form.dataset.vsForm);
  return true;
});

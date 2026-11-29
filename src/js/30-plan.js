/* Tagesplan: Claude entwirft auf claude.ai einen Plan für die Reisetage (Fähigkeit sample).
   Claude sieht dabei nur, was hier mitgeschickt wird, und sucht nicht im Netz: Der Entwurf ist ungeprüft. */
var plan = { laeuft: false, text: '', fehler: '', ctl: null };

function planPrompt(r, idee, wunsch) {
  var tage = tageZwischen(r.von, r.bis) + 1;
  var daten = {
    reise: { titel: r.titel, von: r.von, bis: r.bis, tage: tage },
    idee: idee ? { titel: idee.titel, region: idee.region, land: idee.land, stationen: idee.stationen, zwischenstopp: idee.zwischenstopp || null,
      highlights: idee.highlights, hinweise: idee.hinweise, anreise: idee.anreise, fahrzeit_ab_wohnort_h: fahrt(idee).h } : null,
    familie: { wer: P.familie, wohnort: P.wohnort, mag: P.mag, rahmen: P.rahmen },
    wuensche: wunsch || ''
  };
  return 'Du planst für eine Familie (' + (P.familie || 'Eltern mit Kind') + ') die Tage einer Reise. Schreibe auf Deutsch, warm und konkret.\n' +
    'Regeln:\n' +
    '- Genau ' + tage + ' Tage, vom ' + r.von + ' bis ' + r.bis + ', jeder Tag mit Datum im Format JJJJ-MM-TT.\n' +
    '- Erster Tag Anreise, letzter Tag Abreise; bei zwei Stationen ein Wechseltag mit kurzer Fahrt. Höchstens ein großes Programm pro Tag, Wanderungen 2–4 Stunden, ein ruhiger Tag pro Station.\n' +
    '- Nutze vor allem die Orte aus "highlights" und "stationen". Erfinde keine Öffnungszeiten, Preise oder Adressen. Was du nicht sicher weißt, schreibst du als Frage zum Nachsehen in "hinweise".\n' +
    '- Je Tag eine Schlechtwetter-Alternative.\n' +
    '- Je Tag "koord": ungefähre Koordinate [Breite, Länge] des Ortes, an dem der Tag hauptsächlich spielt (für die Karte des Tourenplaners). Nur wenn du den Ort sicher kennst, sonst null.\n' +
    '- Berücksichtige die Wünsche, falls angegeben.\n' +
    'Antworte NUR mit JSON ohne Erklärung davor oder danach, in diesem Schema:\n' +
    '{"tage":[{"datum":"JJJJ-MM-TT","ort":"Station","koord":[47.1,11.2],"titel":"kurzer Tagestitel","vormittag":"…","nachmittag":"…","abend":"…","schlechtwetter":"…"}],"hinweise":["…"]}\n\n' +
    'Daten:\n' + JSON.stringify(daten);
}
// Koordinate eines Tages: nur Zahlen in Europa und höchstens 250 km vom Ziel der Idee, sonst verworfen
function tagKoord(k, ziel) {
  if (!Array.isArray(k) || k.length !== 2) return null;
  var a = Number(k[0]), b = Number(k[1]);
  if (!isFinite(a) || !isFinite(b) || a < 34 || a > 60 || b < -11 || b > 30) return null;
  if (ziel && km([a, b], ziel) > 250) return null;
  return [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5];
}
function jsonAus(text, ziel) {
  var a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('kein JSON');
  var o = JSON.parse(text.slice(a, b + 1));
  if (!o || !Array.isArray(o.tage) || !o.tage.length) throw new Error('keine Tage');
  o.tage = o.tage.slice(0, 31).map(function (t) {
    return { datum: String(t.datum || ''), ort: String(t.ort || ''), koord: tagKoord(t.koord, ziel), titel: String(t.titel || ''), vormittag: String(t.vormittag || ''),
      nachmittag: String(t.nachmittag || ''), abend: String(t.abend || ''), schlechtwetter: String(t.schlechtwetter || '') };
  });
  o.hinweise = (Array.isArray(o.hinweise) ? o.hinweise : []).slice(0, 12).map(String);
  return o;
}
var FEHLERTEXT = {
  not_granted: 'Claude wurde für diese Seite nicht erlaubt. In den Berechtigungen des Artifacts lässt sich das ändern.',
  rate_limited: 'Gerade zu viele Anfragen. In ein paar Minuten noch einmal.',
  cancelled: 'Abgebrochen.'
};
function entwerfen() {
  var id = zustand.reise, r = REISEN[id];
  if (!S.sample || !r || !r.von || !r.bis || plan.laeuft) return;
  var idee = r.ideeId && IDEE[r.ideeId];
  var wunsch = ($('plan-wunsch') && $('plan-wunsch').value.trim()) || '';
  plan = { laeuft: true, text: '', fehler: '', ctl: new AbortController() };
  render();
  S.sample(planPrompt(r, idee, wunsch), {
    signal: plan.ctl.signal, modelTier: 'default', cache: false,
    onText: function (e) { plan.text = e.text; var z = $('plan-fortschritt'); if (z) z.textContent = 'Claude schreibt … ' + e.text.length + ' Zeichen'; }
  }).then(function (res) {
    var o = jsonAus(res.text, idee && idee.koord);
    o.erstellt = new Date().toISOString(); o.wunsch = wunsch; o.fuer = { von: r.von, bis: r.bis };
    LISTEN = LISTEN || {}; LISTEN.plan = o;
    plan = { laeuft: false, text: '', fehler: '', ctl: null };
    setze(listenPfad(id), 'plan', o);
    render();
  }, function (e) {
    plan = { laeuft: false, text: '', fehler: FEHLERTEXT[e && e.code] || 'Der Entwurf hat nicht geklappt. Noch einmal versuchen.', ctl: null };
    render();
  }).catch(function () {
    plan = { laeuft: false, text: '', fehler: 'Claude hat keinen lesbaren Plan geliefert. Noch einmal versuchen.', ctl: null };
    render();
  });
}
function tabPlan(id, r) {
  var p = LISTEN && LISTEN.plan;
  var kopf;
  if (!S.sample) kopf = '<p class="hinweis">Den Entwurf schreibt Claude. Das geht nur, wenn Zenithora auf claude.ai geöffnet ist.</p>';
  else if (!r.von || !r.bis) kopf = '<p class="hinweis">Erst im Überblick Von und Bis eintragen, dann kann Claude die Tage planen.</p>';
  else kopf = '<form class="felder" data-plan="1"><label for="plan-wunsch">Wünsche (optional)</label>' +
    '<input id="plan-wunsch" maxlength="300" placeholder="z. B. Ankunft erst nachmittags, ein Badetag, kein Museum am Montag" value="' + esc((p && p.wunsch) || '') + '">' +
    (plan.laeuft ? '<p id="plan-fortschritt" class="hinweis" aria-live="polite">Claude denkt nach … das dauert meist eine halbe bis eine Minute.</p><button type="button" data-plan-stopp="1">Stopp</button>'
      : '<button type="submit" class="haupt">' + (p ? 'Neu entwerfen' : 'Tagesplan entwerfen') + '</button>') +
    (plan.fehler ? '<p class="rot">' + esc(plan.fehler) + '</p>' : '') + '</form>';
  if (!p) return kopf + '<div class="leer">Noch kein Tagesplan. Claude nimmt die Höhepunkte der Idee, eure Vorlieben und die Reisedaten und macht daraus einen Vorschlag für jeden Tag.</div>';
  var veraltet = p.fuer && (p.fuer.von !== r.von || p.fuer.bis !== r.bis);
  var idee = r.ideeId && IDEE[r.ideeId];
  return kopf +
    '<p class="hinweis">Entwurf von Claude vom ' + datumLang(String(p.erstellt).slice(0, 10)) + ', nicht geprüft: Öffnungszeiten, Wege und Preise vor Ort nachsehen.' +
    (veraltet ? ' <span class="rot">Die Reisedaten haben sich seitdem geändert.</span>' : '') + '</p>' +
    '<div class="tage">' + p.tage.map(function (t) {
      var d = /^\d{4}-\d{2}-\d{2}$/.test(t.datum) ? wochentag(t.datum) + ' ' + datum(t.datum) : esc(t.datum);
      var k = t.koord || (idee && idee.koord);
      var tour = k ? '<a class="knopf-link gug klein" href="' + gugLink(k, t.ort || r.titel) + '" target="_blank" rel="noopener" title="' + (t.koord ? 'Ort des Tages laut Entwurf, ungeprüft' : 'Ziel der Idee') + '">Touren in Gipfel &amp; Gasse</a>' : '';
      return '<article class="tag"><div class="tag-kopf"><span class="tag-datum zahl">' + d + '</span><span class="leise">' + esc(t.ort) + '</span></div>' +
        '<h3>' + esc(t.titel) + '</h3><dl>' +
        (t.vormittag ? '<dt>Vormittag</dt><dd>' + esc(t.vormittag) + '</dd>' : '') +
        (t.nachmittag ? '<dt>Nachmittag</dt><dd>' + esc(t.nachmittag) + '</dd>' : '') +
        (t.abend ? '<dt>Abend</dt><dd>' + esc(t.abend) + '</dd>' : '') +
        (t.schlechtwetter ? '<dt>Bei Regen</dt><dd>' + esc(t.schlechtwetter) + '</dd>' : '') +
        '</dl>' + tour + '</article>';
    }).join('') + '</div>' +
    (p.hinweise && p.hinweise.length ? '<h3>Zum Nachsehen</h3><ul class="highlights">' + p.hinweise.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' : '');
}
KLICK.push(function (t) {
  if (t.dataset.planStopp) { if (plan.ctl) plan.ctl.abort(); return true; }
  return false;
});
SENDEN.push(function (form) {
  if (!form.dataset.plan) return false;
  entwerfen();
  return true;
});

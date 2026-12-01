/* Familie, Gesamt-Darstellung, Ereignisse und Start (erst Browser-Speicher, dann gemeinsamer Speicher, wenn vorhanden). */
/* ---------- Familie: Profil in der App bearbeiten ---------- */
function profilSpeichern(felder) {
  if (!S.schreiben) return;
  PROFIL_EIGEN = Object.assign(kopie(PROFIL_EIGEN) || {}, kopie(felder));
  profilAnwenden(PROFIL_EIGEN);
  render();
  setze('profil', 'familie', PROFIL_EIGEN);
}
function zeilen(t) { return String(t || '').split('\n').map(function (z) { return z.trim(); }).filter(Boolean); }
ANSICHT.familie = function () {
  var dis = S.schreiben ? '' : ' disabled';
  var av = artVorlieben(), lern = Object.keys(av).filter(function (k) { return av[k]; }).sort(function (a, b) { return av[b] - av[a]; });
  var archiv = (P.besucht || []).map(function (b, n) {
    var r = b.reise && REISEN[b.reise], rb = r && r.rueckblick;
    var st = rb && rb.sterne ? Object.keys(rb.sterne).map(function (k) { return rb.sterne[k]; }).filter(Boolean) : [];
    var schnitt = st.length ? Math.round(st.reduce(function (x, y) { return x + y; }, 0) / st.length * 10) / 10 : null;
    return '<div><span class="leise zahl">' + esc(b.jahr ? b.jahr + ' · ' + b.zeit : 'Früher') + '</span><br><b>' + esc(b.orte.join(', ')) + '</b>' +
      (schnitt ? '<br><span class="zahl rb-schnitt">★ ' + String(schnitt).replace('.', ',') + '</span>' + (rb.nochmal ? ' <span class="leise">· nochmal: ' + esc(rb.nochmal) + '</span>' : '') : '') +
      (S.schreiben ? '<button type="button" class="weg" data-besucht-weg="' + n + '" aria-label="Aus dem Archiv entfernen">×</button>' : '') + '</div>';
  }).join('');
  $('ansicht-familie').innerHTML =
    '<h2>Familie</h2>' +
    '<p class="hinweis">Das Profil bestimmt Vorschläge, Fahrzeiten, Tagesplan und was nicht mehr vorgeschlagen wird. Änderungen gelten für alle, die Zenithora öffnen.</p>' +
    '<form class="felder profil-form" data-profil="1">' +
    '<label for="pf-familie">Wer reist</label><input id="pf-familie" maxlength="160" value="' + esc(P.familie) + '"' + dis + '>' +
    '<div class="zwei"><div><label for="pf-wohnort">Wohnort</label><input id="pf-wohnort" maxlength="60" value="' + esc(P.wohnort) + '"' + dis + '></div>' +
    '<div><label>Lage auf der Karte</label><div class="knoepfe"><span class="leise zahl">' + P.heimat_koord.map(function (x) { return x.toFixed(3); }).join(', ') + '</span>' +
    '<button type="button" data-wohnort-waehlen="1"' + dis + '>Auf der Karte wählen</button></div></div></div>' +
    (km(P.heimat_koord, P0.heimat_koord) >= 8 ? '<p class="hinweis">Anderer Wohnort als in den Daten: Fahrzeiten sind jetzt grob aus der Luftlinie geschätzt (mit ≈ markiert).</p>' : '') +
    '<div class="zwei"><div><label for="pf-personen">Personen (mit Komma)</label><input id="pf-personen" maxlength="160" value="' + esc(P.personen.join(', ')) + '"' + dis + '></div>' +
    '<div><label for="pf-fahrt">Höchste Fahrzeit im Auto (Stunden)</label><input id="pf-fahrt" type="number" min="1" max="12" step="0.5" value="' + esc(P.max_fahrzeit_h) + '"' + dis + '></div></div>' +
    '<label for="pf-mag">Was gefällt (eine Zeile je Punkt)</label><textarea id="pf-mag" rows="4"' + dis + '>' + esc(P.mag.join('\n')) + '</textarea>' +
    '<label for="pf-rahmen">Rahmen (eine Zeile je Punkt)</label><textarea id="pf-rahmen" rows="4"' + dis + '>' + esc(P.rahmen.join('\n')) + '</textarea>' +
    '</form>' +
    (lern.length ? '<p class="hinweis">Aus euren Rückblicken: ' + lern.map(function (k) { return esc(ARTEN[k] || k) + ' ' + (av[k] > 0 ? '+' : '') + String(Math.round(av[k] * 10) / 10).replace('.', ','); }).join(' · ') + '</p>' : '') +
    '<h2>Da waren wir schon</h2>' +
    '<p class="hinweis">Diese Orte schlägt Zenithora nicht mehr vor. Neue kommen über den Rückblick einer Reise dazu oder hier von Hand.</p>' +
    '<div class="archiv">' + archiv + '</div>' +
    (S.schreiben ? '<form class="neu" data-besucht-neu="1"><label for="bn-orte" class="nur-sr">Orte</label><input id="bn-orte" maxlength="120" placeholder="Ort, z. B. Salzburg" required>' +
      '<label for="bn-jahr" class="nur-sr">Jahr</label><input id="bn-jahr" type="number" min="1990" max="2100" placeholder="Jahr" value="' + new Date().getFullYear() + '">' +
      '<label for="bn-zeit" class="nur-sr">Reisezeit</label><input id="bn-zeit" maxlength="30" placeholder="z. B. Sommer"><button type="submit">Hinzufügen</button></form>' : '') +
    (S.schreiben && PROFIL_EIGEN ? (zustand.profilFrage
      ? '<div class="frage">Alle Änderungen am Profil verwerfen und den Stand aus dem Repo nehmen? <button type="button" class="gefahr" data-profil-zurueck="ja">Ja, zurücksetzen</button> <button type="button" data-profil-zurueck="nein">Abbrechen</button></div>'
      : '<p><button type="button" class="leise-knopf" data-profil-zurueck="fragen">Profil auf den Grundstand zurücksetzen</button></p>') : '') +
    blockSicherung() +
    '<p class="hinweis">Ferientermine: ' + esc(F.quelle) + '</p>';
};
KLICK.push(function (t) {
  if (t.dataset.wohnortWaehlen) { zustand.wohnortWaehlen = true; zustand.sicht = 'karte'; render(); window.scrollTo(0, 0); return true; }
  if (t.dataset.besuchtWeg != null) { var b = kopie(P.besucht); b.splice(Number(t.dataset.besuchtWeg), 1); profilSpeichern({ besucht: b }); return true; }
  if (t.dataset.profilZurueck) {
    if (t.dataset.profilZurueck === 'fragen') zustand.profilFrage = true;
    else if (t.dataset.profilZurueck === 'ja') { zustand.profilFrage = false; PROFIL_EIGEN = null; profilAnwenden(null); weg('profil', 'familie'); }
    else zustand.profilFrage = false;
    render(); return true;
  }
  return false;
});
AENDERUNG.push(function (el, ev) {
  if (ev.type !== 'change' || !el.id || el.id.indexOf('pf-') !== 0) return false;
  var v = el.value;
  if (el.id === 'pf-familie' && v.trim()) profilSpeichern({ familie: v.trim() });
  if (el.id === 'pf-wohnort' && v.trim()) profilSpeichern({ wohnort: v.trim() });
  if (el.id === 'pf-personen') { var ps = v.split(',').map(function (x) { return x.trim(); }).filter(Boolean); if (ps.length) profilSpeichern({ personen: ps }); }
  if (el.id === 'pf-fahrt' && Number(v) > 0) profilSpeichern({ max_fahrzeit_h: Number(v) });
  if (el.id === 'pf-mag') profilSpeichern({ mag: zeilen(v) });
  if (el.id === 'pf-rahmen') profilSpeichern({ rahmen: zeilen(v) });
  return true;
});
SENDEN.push(function (form) {
  if (!form.dataset.besuchtNeu) return false;
  var orte = $('bn-orte').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  if (!orte.length) return true;
  profilSpeichern({ besucht: (P.besucht || []).concat([{ jahr: Number($('bn-jahr').value) || null, zeit: $('bn-zeit').value.trim() || 'Reise', orte: orte }]) });
  return true;
});

var SICHTEN = ['ideen', 'reisen', 'ferien', 'merkliste', 'karte', 'familie'];
var spaeter = false;
function tippt() {
  var a = document.activeElement;
  if (!a || !a.closest || !a.closest('.rahmen')) return false;
  if (a.tagName === 'TEXTAREA') return true;
  return a.tagName === 'INPUT' && /^(text|number|date|url|search|tel|time|)$/.test(a.type || '');
}
function render() {
  if (tippt()) { spaeter = true; return; }
  spaeter = false;
  SICHTEN.forEach(function (s) { $('ansicht-' + s).hidden = zustand.sicht !== s; });
  document.body.classList.toggle('sicht-karte', zustand.sicht === 'karte');
  Array.prototype.forEach.call(document.querySelectorAll('.nav button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.sicht === zustand.sicht)); });
  var anz = Object.keys(REISEN).length;
  $('nav-reisen-zahl').textContent = anz ? String(anz) : '';
  (ANSICHT[zustand.sicht] || ANSICHT.ideen)();
}
document.addEventListener('focusout', function () { if (spaeter) setTimeout(function () { if (spaeter) render(); }, 0); });

document.addEventListener('click', function (ev) {
  var t = ev.target.closest('button, [data-karte]');
  if (!t || t.disabled) return;
  if (t.dataset.sicht) { var neu = zustand.sicht !== t.dataset.sicht; zustand.sicht = t.dataset.sicht; merkAnsicht(); render(); if (neu) window.scrollTo(0, 0); return; }
  for (var i = 0; i < KLICK.length; i++) if (KLICK[i](t, ev)) return;
});
document.addEventListener('keydown', function (ev) {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('[data-karte]')) { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
['change', 'input'].forEach(function (typ) {
  document.addEventListener(typ, function (ev) {
    var el = ev.target;
    for (var i = 0; i < AENDERUNG.length; i++) if (AENDERUNG[i](el, ev)) return;
  });
});
document.addEventListener('submit', function (ev) {
  ev.preventDefault();
  var form = ev.target;
  for (var i = 0; i < SENDEN.length; i++) if (SENDEN[i](form)) return;
});

/* ---------- Abos ---------- */
var abosGrund = [], aboReise = null, aboReiseId = null;
function abonniereGrund() {
  abosGrund.forEach(function (f) { f(); });
  abosGrund = [
    abo('stimmen', function (docs) {
      if (!docs) return;
      STIMMEN = kopie(docs);
      var fremde = Object.keys(STIMMEN).filter(function (k) { return k !== S.ich && !S.namen[k]; });
      if (fremde.length && S.user && S.user.profiles) {
        S.user.profiles(fremde).then(function (ps) { fremde.forEach(function (k) { S.namen[k] = (ps[k] && ps[k].name) || 'jemand'; }); render(); }, function () {});
      }
      render();
    }),
    abo('profil', function (docs) {
      if (!docs) return;
      PROFIL_EIGEN = docs.familie ? kopie(docs.familie) : null;
      profilAnwenden(PROFIL_EIGEN);
      render();
    }),
    abo('einfaelle', function (docs) { if (docs) { EINFAELLE = kopie(docs); if (zustand.sicht === 'merkliste') render(); } }),
    abo('vorschlaege', function (docs) { if (docs) { VORSCHLAEGE = kopie(docs); if (zustand.sicht === 'ferien' || zustand.sicht === 'karte') render(); } }),
    abo('reisen', function (docs) {
      if (!docs) return;
      REISEN = kopie(docs);
      if (zustand.reise && !REISEN[zustand.reise] && aboReiseId === zustand.reise && LISTEN) { zustand.reise = null; LISTEN = null; }
      render();
    })
  ];
}
function abonniereReise() {
  if (aboReise && aboReiseId === zustand.reise) return;
  if (aboReise) { aboReise(); aboReise = null; }
  aboReiseId = zustand.reise;
  if (!zustand.reise) return;
  var id = zustand.reise;
  aboReise = abo(listenPfad(id), function (docs) {
    if (!docs || zustand.reise !== id) return;
    LISTEN = kopie(docs);
    render();
  });
}

/* ---------- Start ---------- */
$('logo').innerHTML = LOGO;
if (window.matchMedia && window.matchMedia('(min-width: 721px)').matches) $('filter-klappe').open = true;
render();
abonniereGrund();
abonniereReise();

function verbinde() {
  if (!window.claude || !window.claude.use) return;
  window.claude.use('sample').then(function (s) { S.sample = s || null; render(); }, function () {});
  window.claude.use('downloads').then(function (d) { S.downloads = d || null; }, function () {});
  Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
    var db = r[0], user = r[1];
    if (!db || !user) return;
    return user.id().then(function (uid) {
      if (!uid) return;
      S.art = 'db'; S.db = db; S.user = user; S.ich = uid;
      STIMMEN = {}; EINFAELLE = {}; VORSCHLAEGE = {}; REISEN = {}; LISTEN = null; PROFIL_EIGEN = null; profilAnwenden(null);
      Promise.resolve(user.can ? user.can('data.write') : null).then(function (d) { if (d === false) { S.schreiben = false; render(); } });
      var uhr = setTimeout(function () { melde('Der gemeinsame Speicher antwortet noch nicht. Die Anzeige kann veraltet sein.'); }, 10000);
      var einmal = abo('reisen', function () { clearTimeout(uhr); setTimeout(function () { einmal(); }, 0); });
      if (aboReise) { aboReise(); aboReise = null; aboReiseId = null; }
      abonniereGrund();
      abonniereReise();
      render();
    });
  }).catch(function () {});
}
verbinde();

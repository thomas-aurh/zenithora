/* Abgleich mit Supabase: Speicherart „supabase“ hinter abo/setze/aendere/weg (00-kern.js).
   Jede Änderung geht sofort in eine Kopie im Gerät (Anzeige) und in eine Warteschlange; online wird sie an die
   Datenbankfunktion dok_schreiben geschickt, sonst beim nächsten Netz. Konflikte: Zeit der Änderung auf dem Gerät,
   „aendern“ wird tief zusammengeführt, „loeschen“ setzt geloescht. Die reinen Teile (oben) laufen auch in Node
   (test/sync_test.js). */

/* ---------- reine Teile ---------- */
function istObjekt(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
// wie jsonb_tief in der Datenbank: Objekte verschmelzen, alles andere ersetzen
function zusammenfuehren(a, b) {
  if (!istObjekt(a) || !istObjekt(b)) return b === undefined ? a : JSON.parse(JSON.stringify(b));
  var r = {};
  Object.keys(a).forEach(function (k) { r[k] = a[k]; });
  Object.keys(b).forEach(function (k) { r[k] = k in a ? zusammenfuehren(a[k], b[k]) : JSON.parse(JSON.stringify(b[k])); });
  return r;
}
function zeitWert(z) { var t = Date.parse(z || ''); return isNaN(t) ? 0 : t; }
// Eine Änderung { id, art: setzen|aendern|loeschen, daten, zeit } auf eine Sammlung { id: { daten, geaendert, geloescht } }
// anwenden; ältere Änderungen als die gespeicherte Fassung werden verworfen. Gibt die neue Sammlung zurück.
function dokAnwenden(sammlung, e) {
  var neu = Object.assign({}, sammlung), alt = sammlung[e.id];
  if (alt && zeitWert(alt.geaendert) > zeitWert(e.zeit)) return neu;
  var daten = e.art === 'loeschen' ? {} : e.art === 'aendern' && alt && !alt.geloescht ? zusammenfuehren(alt.daten || {}, e.daten || {}) : JSON.parse(JSON.stringify(e.daten || {}));
  neu[e.id] = { daten: daten, geaendert: e.zeit, geloescht: e.art === 'loeschen' };
  return neu;
}
// Zeile vom Server übernehmen, außer die Kopie ist neuer (eigene Änderung wartet noch)
function zeileAnwenden(sammlung, z) {
  var neu = Object.assign({}, sammlung), alt = sammlung[z.id];
  if (alt && zeitWert(alt.geaendert) > zeitWert(z.geaendert)) return neu;
  neu[z.id] = { daten: z.daten || {}, geaendert: z.geaendert, geloescht: !!z.geloescht };
  return neu;
}
function sichtbar(sammlung) {
  var r = {};
  Object.keys(sammlung || {}).forEach(function (id) { if (!sammlung[id].geloescht) r[id] = JSON.parse(JSON.stringify(sammlung[id].daten)); });
  return r;
}
// Warteschlange der Reihe nach senden; bei einem Fehler anhalten und den Rest behalten. Liefert die übrigen Einträge.
function wsAbarbeiten(ws, senden) {
  var rest = ws.slice();
  function weiter() {
    if (!rest.length) return Promise.resolve(rest);
    return Promise.resolve().then(function () { return senden(rest[0]); }).then(function () { rest.shift(); return weiter(); }, function () { return rest; });
  }
  return weiter();
}
if (typeof module !== 'undefined' && module.exports) module.exports = { zusammenfuehren: zusammenfuehren, dokAnwenden: dokAnwenden, zeileAnwenden: zeileAnwenden, sichtbar: sichtbar, wsAbarbeiten: wsAbarbeiten };

/* ---------- Netz und Kopie im Gerät (nur im Browser) ---------- */
var SB = { client: null, sitzung: null, familie: null, kopie: {}, ws: [], abos: {}, kanal: null, sendet: false, stand: null, fehler: null, geladen: false };
function sbLies(k, def) { try { var v = localStorage.getItem('zt:sb:' + k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
function sbSchreib(k, v) { try { localStorage.setItem('zt:sb:' + k, JSON.stringify(v)); } catch (e) {} }
function sbBereit() { return typeof window !== 'undefined' && !window.claude && !!window.supabase && !!(D.dienst && D.dienst.url && D.dienst.anonKey); }
function sbMelden(pfad) { (SB.abos[pfad] || []).forEach(function (cb) { cb(sichtbar(SB.kopie[pfad])); }); }
function sbKopieSichern() { sbSchreib('dok', SB.kopie); sbSchreib('ws', SB.ws); sbStatus(); }

function sbAbo(pfad, cb) {
  (SB.abos[pfad] = SB.abos[pfad] || []).push(cb);
  cb(sichtbar(SB.kopie[pfad]));
  return function () { SB.abos[pfad] = (SB.abos[pfad] || []).filter(function (f) { return f !== cb; }); };
}
function sbAendern(pfad, id, art, daten) {
  var e = { pfad: pfad, id: id, art: art, daten: daten == null ? null : JSON.parse(JSON.stringify(daten)), zeit: new Date().toISOString() };
  SB.kopie[pfad] = dokAnwenden(SB.kopie[pfad] || {}, e);
  SB.ws.push(e);
  sbKopieSichern();
  sbMelden(pfad);
  sbSenden();
  return Promise.resolve();
}
function sbSenden() {
  if (SB.sendet || !SB.client || !SB.sitzung || !SB.familie || !SB.ws.length || (typeof navigator !== 'undefined' && navigator.onLine === false)) { sbStatus(); return; }
  SB.sendet = true;
  wsAbarbeiten(SB.ws, function (e) {
    return SB.client.rpc('dok_schreiben', { p_pfad: e.pfad, p_id: e.id, p_daten: e.daten, p_art: e.art, p_zeit: e.zeit }).then(function (r) {
      if (r.error) { SB.fehler = r.error; throw r.error; }
      if (r.data) { SB.kopie[e.pfad] = zeileAnwenden(SB.kopie[e.pfad] || {}, r.data); }
      SB.ws = SB.ws.filter(function (x) { return x !== e; });
      SB.fehler = null;
    });
  }).then(function () {
    SB.sendet = false;
    sbKopieSichern();
    // Fehler: in 20 s noch einmal (Netz weg, Sitzung abgelaufen); die Einträge bleiben in der Warteschlange
    if (SB.ws.length && SB.fehler) setTimeout(sbSenden, 20000);
  });
}
function sbZeilen(zeilen) {
  var geaendert = {};
  zeilen.forEach(function (z) { SB.kopie[z.pfad] = zeileAnwenden(SB.kopie[z.pfad] || {}, z); geaendert[z.pfad] = true; if (!SB.stand || zeitWert(z.geaendert) > zeitWert(SB.stand)) SB.stand = z.geaendert; });
  sbSchreib('stand', SB.stand);
  sbKopieSichern();
  Object.keys(geaendert).forEach(sbMelden);
}
// Inhalte (Ideen, Grund-Profil, Vorlagen, Klima, eigene Ferienangaben) laden und in die App setzen
function sbInhalte(zeilen) {
  var inh = {};
  zeilen.forEach(function (z) { inh[z.schluessel] = z.daten; });
  sbSchreib('inhalte', inh);
  inhalteAnwenden(inh);
}
function sbLaden() {
  var c = SB.client;
  return c.from('mitglieder').select('familie_id,user_id,name').then(function (r) {
    if (r.error) throw r.error;
    var ich = (r.data || []).filter(function (m) { return m.user_id === SB.sitzung.user.id; })[0];
    if (!ich) { SB.fehler = { message: 'Dieses Konto gehört zu keiner Familie.' }; throw SB.fehler; }
    SB.familie = ich.familie_id;
    (r.data || []).forEach(function (m) { S.namen[m.user_id] = m.name || 'jemand'; });
    sbSchreib('familie', { id: SB.familie, namen: S.namen });
    return c.from('inhalte').select('schluessel,daten');
  }).then(function (r) {
    if (r.error) throw r.error;
    sbInhalte(r.data || []);
    var q = c.from('dokumente').select('pfad,id,daten,geaendert,geloescht').order('geaendert');
    if (SB.stand) q = q.gt('geaendert', SB.stand);
    return q;
  }).then(function (r) {
    if (r.error) throw r.error;
    sbZeilen(r.data || []);
    SB.geladen = true; SB.fehler = null;
    sbLive();
    sbSenden();
    render();
  });
}
function sbLive() {
  if (SB.kanal || !SB.familie) return;
  SB.kanal = SB.client.channel('dokumente-' + SB.familie)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dokumente', filter: 'familie_id=eq.' + SB.familie }, function (p) { if (p.new && p.new.pfad) sbZeilen([p.new]); })
    .subscribe();
}
function sbAngemeldet(sitzung) {
  var neuerNutzer = SB.sitzung && SB.sitzung.user.id !== sitzung.user.id;
  SB.sitzung = sitzung; S.ich = sitzung.user.id; S.user = { id: sitzung.user.id, email: sitzung.user.email };
  if (neuerNutzer) sbVergessen(false);
  render();
  sbLaden().catch(function (e) { SB.fehler = e; sbStatus(); render(); });
}
// Abmelden: Kopie im Gerät löschen (sonst sähe ein anderes Konto die alten Daten)
function sbVergessen(ganz) {
  ['dok', 'ws', 'inhalte', 'stand', 'familie'].forEach(function (k) { try { localStorage.removeItem('zt:sb:' + k); } catch (e) {} });
  SB.kopie = {}; SB.ws = []; SB.stand = null; SB.familie = null; SB.geladen = false;
  if (SB.kanal) { SB.client.removeChannel(SB.kanal); SB.kanal = null; }
  if (ganz) { SB.sitzung = null; S.ich = 'ich'; S.user = null; }
  inhalteAnwenden(null);
  Object.keys(SB.abos).forEach(sbMelden);
}
function sbStart() {
  S.art = 'supabase';
  SB.client = window.supabase.createClient(D.dienst.url, D.dienst.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'zt:sb:auth' }
  });
  SB.kopie = sbLies('dok', {}); SB.ws = sbLies('ws', []); SB.stand = sbLies('stand', null);
  var fam = sbLies('familie', null); if (fam) { SB.familie = fam.id; S.namen = fam.namen || {}; }
  var inh = sbLies('inhalte', null); if (inh) inhalteAnwenden(inh);
  SB.client.auth.onAuthStateChange(function (ereignis, sitzung) {
    if (ereignis === 'SIGNED_IN' && sitzung && (!SB.sitzung || SB.sitzung.user.id !== sitzung.user.id)) sbAngemeldet(sitzung);
    else if (ereignis === 'TOKEN_REFRESHED' && sitzung) { SB.sitzung = sitzung; sbSenden(); }
    else if (ereignis === 'SIGNED_OUT') { sbVergessen(true); render(); }
  });
  return SB.client.auth.getSession().then(function (r) {
    var s = r && r.data && r.data.session;
    if (s) sbAngemeldet(s); else render();
  });
}
function sbStatus() {
  var el = typeof document !== 'undefined' && document.getElementById('sync-status');
  if (!el) return;
  var offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  var text = '', art = '';
  if (S.art !== 'supabase' || !SB.sitzung) text = '';
  else if (offline) { text = 'offline' + (SB.stand ? ', Stand vom ' + datumLang(String(SB.stand).slice(0, 10)) : '') + (SB.ws.length ? ' · ' + SB.ws.length + ' Änderung' + (SB.ws.length > 1 ? 'en warten' : ' wartet') : ''); art = 'aus'; }
  else if (SB.fehler) { text = 'Server antwortet nicht' + (SB.ws.length ? ' · ' + SB.ws.length + ' warten' : ''); art = 'fehler'; }
  else if (SB.ws.length) { text = SB.ws.length + ' Änderung' + (SB.ws.length > 1 ? 'en werden' : ' wird') + ' gesendet'; art = 'sendet'; }
  else if (SB.geladen) { text = 'abgeglichen'; art = 'ok'; }
  el.textContent = text; el.hidden = !text; el.className = 'sync-status ' + art;
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', function () { sbStatus(); if (SB.sitzung && !SB.geladen) sbLaden().catch(function () {}); else sbSenden(); });
  window.addEventListener('offline', sbStatus);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && SB.sitzung && SB.familie && navigator.onLine !== false) sbLaden().catch(function (e) { SB.fehler = e; sbStatus(); });
  });
}

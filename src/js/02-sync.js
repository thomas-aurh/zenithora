/* Abgleich mit Supabase: Speicherart „supabase“ hinter abo/setze/aendere/weg (00-kern.js).
   Jede Änderung geht sofort in eine Kopie im Gerät (Anzeige) und in eine Warteschlange; online wird sie an die
   Datenbankfunktion dok_schreiben geschickt, sonst beim nächsten Netz. Konflikte: Zeit der Änderung auf dem Gerät,
   „aendern“ wird tief zusammengeführt, „loeschen“ setzt geloescht. Nachgeladen wird nach der Zeit des Servers
   (eingegangen), nicht nach der Gerätezeit: eine offline gemachte Änderung kommt später an, als ihre Zeit sagt.
   Lehnt der Server eine Änderung ab, wird sie zur Seite gelegt, damit die übrigen ankommen. Die reinen Teile (oben)
   laufen auch in Node (test/sync_test.js). */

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
// Höchste Eingangszeit der Zeilen (Zeit des Servers); ohne eingegangen bleibt der alte Stand
function neuerStand(stand, zeilen) {
  zeilen.forEach(function (z) { if (z.eingegangen && zeitWert(z.eingegangen) > zeitWert(stand)) stand = z.eingegangen; });
  return stand;
}
// Ab wann nachladen: zwei Minuten vor dem Stand. Zeilen aus Schreibvorgängen, die früher begonnen, aber später
// abgeschlossen haben, tragen eine etwas ältere Eingangszeit; doppelt geladene Zeilen schaden nicht.
var NACHLADEN_VORLAUF_MS = 2 * 60 * 1000;
function nachladenAb(stand) { var t = zeitWert(stand); return t ? new Date(t - NACHLADEN_VORLAUF_MS).toISOString() : null; }
// Art eines Fehlers beim Senden (Antwort von supabase-js: { error, status }):
// netz | anmeldung | konto | server (später noch einmal) oder abgelehnt (der Server will diese Änderung nicht)
function fehlerArt(r) {
  var st = (r && r.status) || 0, err = (r && r.error) || {}, code = String(err.code || '');
  if (st === 401 || /^PGRST30/.test(code) || /jwt/i.test(err.message || '')) return 'anmeldung';
  if (st === 403 || code === '42501') return 'konto';
  if (!st) return 'netz';
  if (st === 408 || st === 429 || st >= 500) return 'server';
  if (st >= 400) return 'abgelehnt';
  return 'server';
}
// Filter für PostgREST (or=…): Zeilen hinter z in der Reihenfolge Eingang, Pfad, Kennung. Werte in Anführungszeichen,
// weil Zeitstempel Punkt und Doppelpunkt enthalten.
function pgWert(v) { return '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }
function hinterZeile(z) {
  var e = pgWert(z.eingegangen), p = pgWert(z.pfad), i = pgWert(z.id);
  return 'eingegangen.gt.' + e + ',and(eingegangen.eq.' + e + ',pfad.gt.' + p + '),and(eingegangen.eq.' + e + ',pfad.eq.' + p + ',id.gt.' + i + ')';
}
if (typeof module !== 'undefined' && module.exports) module.exports = { hinterZeile: hinterZeile, zusammenfuehren: zusammenfuehren, dokAnwenden: dokAnwenden, zeileAnwenden: zeileAnwenden, sichtbar: sichtbar, wsAbarbeiten: wsAbarbeiten, neuerStand: neuerStand, nachladenAb: nachladenAb, fehlerArt: fehlerArt };

/* ---------- Netz und Kopie im Gerät (nur im Browser) ---------- */
var SB = { laedt: null, client: null, sitzung: null, familie: null, kopie: {}, ws: [], abgelehnt: [], abos: {}, kanal: null, sendet: false, stand: null, fehler: null, geladen: false };
var SB_SPALTEN = 'pfad,id,daten,geaendert,geloescht,eingegangen';
function sbLies(k, def) { try { var v = localStorage.getItem('zt:sb:' + k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
function sbSchreib(k, v) { try { localStorage.setItem('zt:sb:' + k, JSON.stringify(v)); } catch (e) { speicherVoll(e); } }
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
      if (r.error) {
        var art = fehlerArt(r);
        if (art === 'abgelehnt') { sbAbgelehnt(e, r.error); return; }
        SB.fehler = { art: art, message: r.error.message || '' }; throw SB.fehler;
      }
      if (r.data) { SB.kopie[e.pfad] = zeileAnwenden(SB.kopie[e.pfad] || {}, r.data); }
      SB.ws = SB.ws.filter(function (x) { return x !== e; });
      SB.fehler = null;
    }, function (err) { SB.fehler = { art: 'netz', message: String((err && err.message) || err) }; throw SB.fehler; });
  }).then(function () {
    SB.sendet = false;
    sbKopieSichern();
    // Fehler: in 20 s noch einmal (Netz weg, Sitzung abgelaufen, Server gestört); die Einträge bleiben in der Warteschlange
    if (SB.ws.length && SB.fehler && SB.fehler.art !== 'konto') setTimeout(sbSenden, 20000);
  });
}
// Vom Server abgelehnte Änderung: aus der Warteschlange nehmen und merken, den Stand des Servers für dieses Dokument
// holen (die Kopie im Gerät zeigt sonst weiter die abgelehnte Fassung)
function sbAbgelehnt(e, err) {
  SB.ws = SB.ws.filter(function (x) { return x !== e; });
  SB.abgelehnt = SB.abgelehnt.concat([{ pfad: e.pfad, id: e.id, art: e.art, zeit: e.zeit, grund: String(err.message || err.code || 'abgelehnt'), am: new Date().toISOString() }]).slice(-20);
  sbSchreib('abgelehnt', SB.abgelehnt);
  melde('Der Server hat eine Änderung abgelehnt (' + String(err.message || 'ohne Grund').slice(0, 120) + '). Es gilt der Stand vom Server.');
  if (SB.ws.some(function (x) { return x.pfad === e.pfad && x.id === e.id; })) return;
  var samm = Object.assign({}, SB.kopie[e.pfad] || {}); delete samm[e.id]; SB.kopie[e.pfad] = samm;
  sbKopieSichern(); sbMelden(e.pfad);
  SB.client.from('dokumente').select(SB_SPALTEN).eq('pfad', e.pfad).eq('id', e.id).maybeSingle().then(function (r) {
    if (r.error || !r.data) return;
    SB.kopie[e.pfad] = zeileAnwenden(SB.kopie[e.pfad] || {}, r.data);
    sbKopieSichern(); sbMelden(e.pfad);
  }, function () {});
}
function sbZeilen(zeilen) {
  var geaendert = {};
  zeilen.forEach(function (z) { SB.kopie[z.pfad] = zeileAnwenden(SB.kopie[z.pfad] || {}, z); geaendert[z.pfad] = true; });
  SB.stand = neuerStand(SB.stand, zeilen);
  sbSchreib('eingang', SB.stand);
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
// Läuft schon ein Laden (Anmeldeereignis und Sitzungsabfrage beim Start, wieder sichtbar), wird es mitbenutzt
function sbLaden() {
  if (SB.laedt) return SB.laedt;
  SB.laedt = sbLadenJetzt();
  var fertig = function () { SB.laedt = null; };
  SB.laedt.then(fertig, fertig);
  return SB.laedt;
}
function sbLadenJetzt() {
  var c = SB.client;
  return c.from('mitglieder').select('familie_id,user_id,name').then(function (r) {
    if (r.error) throw r.error;
    var ich = (r.data || []).filter(function (m) { return m.user_id === SB.sitzung.user.id; })[0];
    if (!ich) { SB.fehler = { art: 'konto', message: 'Dieses Konto gehört zu keiner Familie.' }; throw SB.fehler; }
    SB.familie = ich.familie_id;
    (r.data || []).forEach(function (m) { S.namen[m.user_id] = m.name || 'jemand'; });
    sbSchreib('familie', { id: SB.familie, namen: S.namen });
    return c.from('inhalte').select('schluessel,daten');
  }).then(function (r) {
    if (r.error) throw r.error;
    sbInhalte(r.data || []);
    return sbSeiten(c, SB.stand ? nachladenAb(SB.stand) : null, null);
  }).then(function () {
    SB.geladen = true; SB.fehler = null;
    sbLive();
    sbSenden();
    render();
  });
}
// Dokumente seitenweise laden: Supabase liefert je Abfrage höchstens „Max Rows“ Zeilen (Projekteinstellung). Weiter
// geht es hinter der letzten Zeile (Eingang, Pfad, Kennung), bis eine Seite leer ist; so fehlt keine Zeile, auch wenn
// sich während des Ladens etwas ändert (die geänderte Zeile rückt mit neuem Eingang ans Ende).
function sbSeiten(c, ab, nach) {
  var q = c.from('dokumente').select(SB_SPALTEN).order('eingegangen').order('pfad').order('id');
  if (ab) q = q.gt('eingegangen', ab);
  if (nach) q = q.or(hinterZeile(nach));
  return q.then(function (r) {
    if (r.error) throw r.error;
    var zeilen = r.data || [];
    if (!zeilen.length) return;
    sbZeilen(zeilen);
    var letzte = zeilen[zeilen.length - 1];
    if (nach && letzte.eingegangen === nach.eingegangen && letzte.pfad === nach.pfad && letzte.id === nach.id) return; // Schutz vor Endlosschleife
    return sbSeiten(c, ab, letzte);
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
  ['dok', 'ws', 'inhalte', 'stand', 'eingang', 'familie', 'abgelehnt'].forEach(function (k) { try { localStorage.removeItem('zt:sb:' + k); } catch (e) {} });
  SB.kopie = {}; SB.ws = []; SB.abgelehnt = []; SB.stand = null; SB.familie = null; SB.geladen = false;
  if (SB.kanal) { SB.client.removeChannel(SB.kanal); SB.kanal = null; }
  if (ganz) { SB.sitzung = null; S.ich = 'ich'; S.user = null; }
  inhalteAnwenden(null);
  Object.keys(SB.abos).forEach(sbMelden);
}
function sbStart() {
  S.art = 'supabase';
  SB.client = window.supabase.createClient(D.dienst.url, D.dienst.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'zt:sb:auth' }
  });
  // Stand nach Eingangszeit (eingang); ein alter Stand nach Gerätezeit (stand) gilt nicht mehr, dann einmal alles laden
  SB.kopie = sbLies('dok', {}); SB.ws = sbLies('ws', []); SB.abgelehnt = sbLies('abgelehnt', []); SB.stand = sbLies('eingang', null);
  try { localStorage.removeItem('zt:sb:stand'); } catch (e) {}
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
  var text = '', art = '', titel = '';
  var abgelehnt = SB.abgelehnt.filter(function (a) { return Date.now() - zeitWert(a.am) < 7 * 864e5; });
  if (S.art !== 'supabase' || !SB.sitzung) text = '';
  else if (offline) { text = 'offline' + (SB.stand ? ', Stand vom ' + datumLang(String(SB.stand).slice(0, 10)) : '') + (SB.ws.length ? ' · ' + SB.ws.length + ' Änderung' + (SB.ws.length > 1 ? 'en warten' : ' wartet') : ''); art = 'aus'; }
  else if (SB.fehler) {
    text = ({ netz: 'Server nicht erreichbar', anmeldung: 'Anmeldung abgelaufen', konto: 'Konto ohne Familie', server: 'Server gestört' })[SB.fehler.art] || 'Server antwortet nicht';
    text += SB.ws.length ? ' · ' + SB.ws.length + ' warten' : ''; art = 'fehler'; titel = SB.fehler.message || '';
  }
  else if (SB.ws.length) { text = SB.ws.length + ' Änderung' + (SB.ws.length > 1 ? 'en werden' : ' wird') + ' gesendet'; art = 'sendet'; }
  else if (SB.geladen) { text = 'abgeglichen'; art = 'ok'; }
  if (text && abgelehnt.length) {
    text += ' · ' + abgelehnt.length + ' abgelehnt';
    titel = (titel ? titel + '\n' : '') + abgelehnt.map(function (a) { return a.pfad + '/' + a.id + ': ' + a.grund; }).join('\n');
  }
  el.textContent = text; el.hidden = !text; el.className = 'sync-status ' + art; el.title = titel;
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', function () { sbStatus(); if (SB.sitzung && !SB.geladen) sbLaden().catch(function () {}); else sbSenden(); });
  window.addEventListener('offline', sbStatus);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && SB.sitzung && SB.familie && navigator.onLine !== false) sbLaden().catch(function (e) { SB.fehler = e; sbStatus(); });
  });
}

// Prüft die reinen Teile des Abgleichs (src/js/02-sync.js) ohne Netz: Zusammenführen, Konflikte, Löschen,
// Warteschlange. Aufruf: node test/sync_test.js
'use strict';
const assert = require('assert');
const s = require('../src/js/02-sync.js');
let n = 0;
const fall = (name, fn) => Promise.resolve().then(fn).then(() => { n++; console.log('ok  ' + name); }, (e) => { console.error('FEHLER  ' + name + '\n' + e.stack); process.exit(1); });

(async () => {
  await fall('zwei Geräte haken verschiedene Punkte derselben Packliste ab', () => {
    let l = { packen: { daten: { items: { a: { text: 'Mütze', fertig: false }, b: { text: 'Sonnencreme', fertig: false } } }, geaendert: '2027-01-01T10:00:00Z', geloescht: false } };
    l = s.dokAnwenden(l, { id: 'packen', art: 'aendern', daten: { items: { a: { fertig: true } } }, zeit: '2027-01-01T10:05:00Z' });
    l = s.dokAnwenden(l, { id: 'packen', art: 'aendern', daten: { items: { b: { fertig: true } } }, zeit: '2027-01-01T10:06:00Z' });
    assert.deepStrictEqual(s.sichtbar(l).packen.items, { a: { text: 'Mütze', fertig: true }, b: { text: 'Sonnencreme', fertig: true } });
  });
  await fall('ältere Änderung überschreibt keine neuere', () => {
    let l = s.dokAnwenden({}, { id: 'r1', art: 'setzen', daten: { titel: 'neu' }, zeit: '2027-01-02T00:00:00Z' });
    l = s.dokAnwenden(l, { id: 'r1', art: 'setzen', daten: { titel: 'alt' }, zeit: '2027-01-01T00:00:00Z' });
    assert.strictEqual(s.sichtbar(l).r1.titel, 'neu');
  });
  await fall('Löschen mit späterer Zeit gewinnt, Gerät B sieht die Reise nicht mehr', () => {
    let b = s.zeileAnwenden({}, { id: 'r1', daten: { titel: 'Bohinj' }, geaendert: '2027-01-01T10:00:00+00:00', geloescht: false });
    b = s.zeileAnwenden(b, { id: 'r1', daten: {}, geaendert: '2027-01-03T10:00:00+00:00', geloescht: true });
    assert.deepStrictEqual(s.sichtbar(b), {});
  });
  await fall('eigene wartende Änderung bleibt, wenn eine ältere Zeile vom Server kommt', () => {
    let l = s.dokAnwenden({}, { id: 'r1', art: 'setzen', daten: { titel: 'lokal' }, zeit: '2027-01-05T00:00:00.000Z' });
    l = s.zeileAnwenden(l, { id: 'r1', daten: { titel: 'server' }, geaendert: '2027-01-04T00:00:00+00:00', geloescht: false });
    assert.strictEqual(s.sichtbar(l).r1.titel, 'lokal');
  });
  await fall('Zeitformate des Servers (+00:00) und des Geräts (Z) werden richtig verglichen', () => {
    let l = s.zeileAnwenden({}, { id: 'x', daten: { v: 1 }, geaendert: '2027-01-01T10:00:00.5+00:00', geloescht: false });
    l = s.dokAnwenden(l, { id: 'x', art: 'setzen', daten: { v: 2 }, zeit: '2027-01-01T10:00:00.400Z' });
    assert.strictEqual(s.sichtbar(l).x.v, 1);
  });
  await fall('Zusammenführen ersetzt Listen statt sie zu mischen', () => {
    assert.deepStrictEqual(s.zusammenfuehren({ a: [1, 2], b: { c: 1 } }, { a: [3], b: { d: 2 } }), { a: [3], b: { c: 1, d: 2 } });
  });
  await fall('Warteschlange bleibt bei Fehler (401, offline) erhalten, Reihenfolge bleibt', async () => {
    const gesendet = [];
    const ws = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const rest = await s.wsAbarbeiten(ws, (e) => { if (e.id === 2) return Promise.reject(Object.assign(new Error('JWT expired'), { status: 401 })); gesendet.push(e.id); });
    assert.deepStrictEqual(gesendet, [1]);
    assert.deepStrictEqual(rest.map((e) => e.id), [2, 3]);
    const rest2 = await s.wsAbarbeiten(rest, (e) => { gesendet.push(e.id); });
    assert.deepStrictEqual(gesendet, [1, 2, 3]);
    assert.deepStrictEqual(rest2, []);
  });
  await fall('Nachladen nach Eingangszeit: offline gemachte Änderung eines anderen Geräts geht nicht verloren', () => {
    // PC hat um 11:00 selbst geschrieben (Eingang 11:00); Handy ändert offline um 10:00, lädt um 12:00 hoch
    let stand = s.neuerStand(null, [{ pfad: 'reisen', id: 'r1', geaendert: '2027-01-01T11:00:00Z', eingegangen: '2027-01-01T11:00:01Z' }]);
    const handy = { pfad: 'reisen', id: 'r2', daten: { titel: 'vom Handy' }, geaendert: '2027-01-01T10:00:00Z', eingegangen: '2027-01-01T12:00:00Z', geloescht: false };
    const ab = s.nachladenAb(stand);
    assert.ok(handy.eingegangen > ab, 'Abfrage gt eingegangen findet die Zeile vom Handy');
    assert.ok(!(handy.geaendert > stand), 'nach Gerätezeit wäre sie verloren gegangen');
    stand = s.neuerStand(stand, [handy]);
    assert.strictEqual(stand, '2027-01-01T12:00:00Z');
  });
  await fall('Nachladen beginnt zwei Minuten vor dem Stand, ohne Stand alles', () => {
    assert.strictEqual(s.nachladenAb('2027-01-01T12:00:00+00:00'), '2027-01-01T11:58:00.000Z');
    assert.strictEqual(s.nachladenAb(null), null);
    assert.strictEqual(s.neuerStand('2027-01-01T12:00:00Z', [{ geaendert: '2027-02-01T00:00:00Z' }]), '2027-01-01T12:00:00Z');
  });
  await fall('Fehlerarten: Netz, Anmeldung, Konto, Server bleiben in der Warteschlange, Ablehnung nicht', () => {
    assert.strictEqual(s.fehlerArt({ status: 0, error: { message: 'TypeError: Failed to fetch' } }), 'netz');
    assert.strictEqual(s.fehlerArt({ status: 401, error: { message: 'JWT expired', code: 'PGRST301' } }), 'anmeldung');
    assert.strictEqual(s.fehlerArt({ status: 403, error: { message: 'kein Mitglied einer Familie', code: '42501' } }), 'konto');
    assert.strictEqual(s.fehlerArt({ status: 503, error: { message: 'Service Unavailable' } }), 'server');
    assert.strictEqual(s.fehlerArt({ status: 429, error: { message: 'Too Many Requests' } }), 'server');
    assert.strictEqual(s.fehlerArt({ status: 400, error: { message: 'unbekannte Art x', code: 'P0001' } }), 'abgelehnt');
  });
  await fall('abgelehnter Eintrag hält die Warteschlange nicht auf', async () => {
    const gesendet = [], abgelehnt = [];
    const antwort = { 2: { status: 400, error: { message: 'unbekannte Art x' } } };
    const rest = await s.wsAbarbeiten([{ id: 1 }, { id: 2 }, { id: 3 }], (e) => {
      const r = antwort[e.id] || { status: 200, data: {} };
      if (r.error) { if (s.fehlerArt(r) === 'abgelehnt') { abgelehnt.push(e.id); return; } return Promise.reject(r.error); }
      gesendet.push(e.id);
    });
    assert.deepStrictEqual(gesendet, [1, 3]);
    assert.deepStrictEqual(abgelehnt, [2]);
    assert.deepStrictEqual(rest, []);
  });
  await fall('Seiten: Filter hinter der letzten Zeile, Werte in Anführungszeichen', () => {
    assert.strictEqual(s.hinterZeile({ eingegangen: '2027-01-01T12:00:00.5+00:00', pfad: 'reisen/r1/listen', id: 'pa"ck' }),
      'eingegangen.gt."2027-01-01T12:00:00.5+00:00",and(eingegangen.eq."2027-01-01T12:00:00.5+00:00",pfad.gt."reisen/r1/listen"),' +
      'and(eingegangen.eq."2027-01-01T12:00:00.5+00:00",pfad.eq."reisen/r1/listen",id.gt."pa\\"ck")');
  });
  console.log('Abgleich: ' + n + ' Fälle in Ordnung');
})();

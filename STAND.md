# Zenithora: Stand

Was Zenithora kann, steht im [README](README.md). Hier: was offen ist und wie es weitergeht. Die offenen Prüfungen am Gerät
sammelt [GERAETETEST.md](GERAETETEST.md).

## Offen


- **Gerätetest steht aus** (04.12.): Checkliste in `GERAETETEST.md`, deckt die Punkte „Abgleich zwischen zwei
  Geräten“, „Rücksprung nach dem Anmeldelink“, „Reise-Alltag“ und „Zusammenspiel mit Gipfel & Gasse“ unten ab. Thomas
  konnte ihn am 04.12. nicht machen; noch kein Termin.
- **Abgleich zwischen zwei Geräten nicht geprüft:** Anmeldung am PC (Web-App) und am Handy (APK) geht, Stand
  29.11.2026. Offen: auf einem Gerät abhaken und auf dem anderen sehen, dazu einmal offline am Handy ändern und
  danach am PC öffnen (Nachladen nach Eingangszeit, #14). Danach in `dokumente` die Spalten `geaendert` und
  `eingegangen` ansehen (bis 04.12. hat noch kein Gerät geschrieben: 4 Zeilen, alle aus dem Umzug). Beim ersten
  Start nach dem Update lädt jedes Gerät einmal alles neu.
- **Anhänge an Buchungen: Speicher steht, App-Code fehlt.** Der Bucket `anhaenge` (privat, PDF und Bilder bis 10 MB,
  Pfad `<familie_id>/<reise_id>/<buchung_id>/<datei>`, nur die eigene Familie) wurde am 04.12. um 16:06 UTC über die
  Management-API angelegt (Migration `anhaenge_speicher`, Zeit laut Postgres-Log), laut Thomas aus seiner
  Cloud-Session. Das SQL steht jetzt in `supabase/aenderungen/2026-12-04-anhaenge-speicher.sql` und `schema.sql`;
  einen Branch der Cloud-Session gibt es nicht. Offen: in der Cloud-Session nachsehen, ob dort noch nicht gepushte
  Arbeit liegt.
- **Rücksprung in die App nach dem Anmeldelink nicht am Handy geprüft:** gebaut und im Klicktest mit nachgebildetem
  Capacitor grün (#5); beim Test am 29.11. war die App nach dem Update noch angemeldet. Prüfen bei der nächsten Anmeldung.
- **Zweite Person:** Konto anlegen (E-Mail, Zeile in `mitglieder` mit der Familie). E-Mail-Versand läuft seit
  29.11. über eigenes SMTP (bis 30 Anmelde-E-Mails pro Stunde); Registrierung bleibt aus.
- **Aus dem alten Artifact übernommen, weiter offen:** Bundes- und Hauptstraßen nur die wichtigsten (Natural
  Earth; OSM-Abruf mit `werkzeuge/strassen-bauen.js osm` steht aus). Auswahl der Bahnhöfe hat Thomas nicht
  durchgesehen.
- **Reise-Alltag nur im Klicktest geprüft** (01.12.): Wetterbericht mit echtem Open-Meteo-Abruf, Datei einlesen am
  Handy (Dateiauswahl in der Android-App) und Anrufen über tel:-Links noch nicht auf dem Gerät ausprobiert.
- **Zusammenspiel mit Gipfel & Gasse nur im Klicktest geprüft** (01.12.): Reise übergeben, Merkliste als Reiseziele,
  Tour im Ablauf, Einfall und Rückblick empfangen am Pixel ausprobieren; braucht den Bau von Gipfel & Gasse mit
  Übergabe.
- **Supabase pausiert trotz Wach-Abruf** (15.12., 23.12.): Das Projekt stand zweimal auf INACTIVE, obwohl der
  Wach-Abruf (`.github/workflows/wach.yml`, seit 29.11.) alle 3 Tage grün lief; der vom 22.12. bekam noch eine Antwort
  aus der Datenbank. Laut Supabase-Doku zählt „zu wenig Datenbank-Aktivität in einer Woche“, typischerweise reichen
  „ein paar Anfragen am Tag“. Beide Male wieder gestartet, Daten jeweils vollständig. Seit 24.12. (mit dem Merge von
  #23) dreimal am Tag zwei Anfragen, davon eine echte Tabellenabfrage auf `inhalte` (ohne Anmeldung leer). Ob das
  reicht, sagt Supabase nicht genau: Ende Dezember nachsehen, ob das Projekt noch läuft. Sicher verhindert das
  Pausieren nur der bezahlte Tarif (Pro).
- **Rückblick-Link wartet am Gerät ungeprüft** (15.12.): Kommt ein Rückblick aus Gipfel & Gasse bei kaltem Start,
  öffnet Zenithora die Reise jetzt, sobald sie geladen ist (vorher nur, wenn man schon im Reiter Reisen war, und nach
  8 s verworfen). Im Klicktest mit 9 s Ladezeit grün; am Pixel bei E6 mitprüfen.
- **Nächste Funktionen** (Vorschlag 01.12., nicht entschieden): Dokumente und Tickets an Buchungen hängen (der
  Speicher dafür steht schon, siehe oben). Später: Push-Erinnerungen, Kostenaufteilung, Teilen per Link (bräuchte
  Lesen ohne Konto).
- **Später:** Vereinigung mit Gipfel & Gasse (gemeinsames Konto für Touren und Tagebuch).

## Entscheidungen

- **Nachladen nach Eingangszeit des Servers** (04.12.): `dokumente.eingegangen` (Server, `now()`) statt `geaendert`
  (Gerätezeit). Sonst fehlte einem Gerät eine Änderung, die ein anderes offline gemacht und später hochgeladen hat.
  Zwei Minuten Vorlauf, doppelt geladene Zeilen schaden nicht. Konflikte entscheidet weiter `geaendert`.
- **Abgelehnte Änderung zur Seite legen** (04.12.): Lehnt der Server eine Änderung ab (4xx außer 401/403/408/429),
  kommt sie aus der Warteschlange, die Anzeige nennt sie („1 abgelehnt“, Grund im Tooltip), es gilt der Stand vom
  Server. Netz, Anmeldung, Konto und Serverstörung halten die Warteschlange an wie bisher.
- **Öffentliches Repo ohne Familieninhalte** (29.11.): Ideen, Profil, Vorlagen und Klima je Idee liegen in Supabase,
  nicht hier. Sperrliste nur als Geheimnis bzw. lokale Datei.
- **Gipfel & Gasse per eigenem Link-Schema** (01.12.): `gipfelundgasse://ort/…` statt App-Links auf die https-Adresse;
  die bräuchten eine Datei unter thomas-aurh.github.io/.well-known (eigenes Repo). Ob die App da ist, merkt Zenithora
  daran, ob es in den Hintergrund geht; sonst nach 1,5 s die Web-Seite.
- **Rollen der beiden Apps** (01.12.): Zenithora plant den Urlaub, Gipfel & Gasse begleitet ihn vor Ort. Reisetagebuch,
  Fotos, Reiseziele und Gipfelbuch gibt es dort schon, Zenithora baut sie nicht nach. Übergabe als Anker mit Nutzlast
  (JSON, base64url, v 1) in beide Richtungen: `#reise-`, `#ziele-` nach Gipfel & Gasse (App: `gipfelundgasse://anker/…`),
  `#einfall-` nach Zenithora (App: `zenithora://einfall/…`). Gipfel & Gasse fragt vor dem Anlegen und legt nichts doppelt an.
- **Wetter von Open-Meteo** (01.12.): frei, ohne Schlüssel, Abruf nur für Reisen, die in höchstens 15 Tagen beginnen
  oder laufen (16 Vorhersagetage, heute mitgezählt), für den Ort der Idee. Verworfen: Wetter im Service Worker vorhalten (Vorhersage veraltet schnell).
- **Ohne Claude in der App** (29.11.): Tagesplan und Vorschläge von Claude erscheinen nur, wo eine Claude-Schnittstelle
  da ist; neue Ideen kommen über das Einspeisen in Supabase.
- **PC als installierbare Web-App statt .exe**, **Android über Capacitor** wie Gipfel & Gasse.
- **Anmeldung per E-Mail mit Code oder Link, Registrierung aus** (29.11.): Konten legt an, wer Zenithora betreut. Die
  E-Mail enthält Code und Link (eigenes SMTP; mit dem eingebauten Versand von Supabase gingen nur 2 E-Mails pro Stunde
  und keine Code-Vorlage). Der kopierte Link lässt sich auch einfügen.
- **gmail.com = googlemail.com** (29.11.): Ist die eingegebene Schreibweise nicht freigeschaltet, fordert die App den
  Code für die andere an. Ein Konto gibt es je Person nur unter einer der beiden. Die Fehlermeldung nennt die Adresse.
- **Anmeldelink öffnet die Android-App** (29.11.): Die App fordert den Link mit `zenithora://anmeldung` als Ziel an
  (Intent-Filter im Manifest, Plugin @capacitor/app). Die Adresse steht in Supabase unter Authentication → URL
  Configuration → Redirect URLs; fehlt sie, leitet Supabase auf die Site URL (Web-App).

## Auslieferung

Nach dem Merge auf `main` baut GitHub selbst: Web-App auf GitHub Pages (https://thomas-aurh.github.io/zenithora/),
APK im Release „neueste“ (https://github.com/thomas-aurh/zenithora/releases/download/neueste/Zenithora.apk). Beide
Läufe auf grün prüfen; Inhalte kommen aus dem privaten Repo (siehe README).

## Erledigt

- **15.12.** Kleinere Funde aus der Durchsicht vom 04.12. erledigt, nur im Klicktest geprüft:
  - Speicher im Gerät voll: einmal je Start eine Meldung (mit Supabase: offen lassen, bis „abgeglichen“ dasteht; ohne:
    Sicherung speichern), statt Kopie und wartende Änderungen still zu verlieren (`speicherVoll`, `00-kern.js`).
  - Rückblick-Link aus Gipfel & Gasse wartet auf das Laden statt fester 8 s, siehe oben.
  - `sbLaden` lädt in Seiten: weiter hinter der letzten Zeile (Eingang, Pfad, Kennung), bis eine Seite leer ist; damit
    ist „Max Rows“ egal. Kostet je Laden eine Abfrage mehr (die leere Seite).
  - Laden läuft nicht mehr doppelt: Beim Start riefen Anmeldeereignis und Sitzungsabfrage beide `sbLaden`.
  - Familie → Sicherung zeigt die letzte Sicherung auf diesem Gerät; rot, wenn es mit Reisen noch keine gibt oder sie
    30 Tage alt ist. Merkt sich nur das Datum im Gerät, nicht in Supabase.
- **06.12.** Klima je Idee für die sieben neuen Ideen in Supabase (`inhalte`, Schlüssel `klima`) nachgetragen; jetzt
  Klimadaten für alle 73 Ideen. Abruf bei Open-Meteo vom eigenen PC (aus der Cloud-Session Tageslimit). Gegenprobe:
  eine vorhandene Idee über alle 12 Monate nachgerechnet, deckt sich genau (Regentage ab 1 mm).
- **05.12.** Inhalte in Supabase (`inhalte`, Schlüssel `ideen`, nicht im Repo): sieben neue Ideen zu besonderen
  Übernachtungen, dazu Unterkunftstipps in fünf vorhandenen Karten; jetzt 73 Ideen. Alle Angaben nur über die Websuche
  geprüft (`geprueft: websuche`), die Seiten der Anbieter waren aus der Cloud-Session nicht abrufbar. Für die
  Cloud-Sessions gibt es eine eigene Umgebung „zenithora“, die zusätzlich `archive-api.open-meteo.com` erlaubt.
- **04.12.** Ausgeliefert: #17, #18, #19 gemergt, Läufe Prüfung, Web-Seite und App auf `main` grün; die Web-App
  enthält den neuen Hinweistext im Ablauf, die APK im Release „neueste“ ist vom 04.12., 20:46 (UTC). Nächster Schritt:
  Gerätetest nach `GERAETETEST.md`.
- **04.12.** Hinweistext beim Link eines Termins im Ablauf: verweist jetzt auf „🔗 Link“ auf der Web-Seite von Gipfel &
  Gasse (in deren App ist der Knopf ausgeblendet) statt auf „Link teilen“.
- **04.12.** Checkliste für den Gerätetest (`GERAETETEST.md`): Abgleich mit Offline-Fall, Rücksprung nach dem
  Anmeldelink, Reise-Alltag, Zusammenspiel mit Gipfel & Gasse, zweite Person.
- **04.12.** SQL des Speichers `anhaenge` ins Repo geholt (Wortlaut aus Supabase, mit den live gesetzten Regeln
  abgeglichen); Herkunft laut Thomas: seine Cloud-Session vom 04.12.
- **04.12.** Ausgeliefert: #13, #14, #15 gemergt, Läufe Prüfung, Web-Seite und App auf `main` grün. Die Web-App enthält
  die Ferien 2028 und den Abgleich nach `eingegangen`; die APK im Release „neueste“ ist vom 04.12., 19:58 (UTC). SQL
  für `eingegangen` am 04.12. in Supabase angewendet (Migration `dokumente_eingegangen`; Spalte, Index, Funktion und
  Rechte geprüft).
- **04.12.** Abgleich lädt nach Eingangszeit des Servers; abgelehnte Änderung blockiert die Warteschlange nicht mehr,
  Anzeige nennt die Art des Fehlers. Spalte per `supabase/aenderungen/2026-12-04-eingegangen.sql`. Klicktest
  `test/abgleich_test.js` mit nachgebildetem Supabase.
- **04.12.** Klicktest mit fester Uhr (1.12.2026, `page.clock`): Ferien, Fristen und Termine darin veralten nicht mehr.
- **04.12.** Ferien bis Weihnachten 2028/29 nach der amtlichen Ferienordnung (Bekanntmachung vom 7.12.2022, gilt bis
  2029/30), gegengeprüft; Herbst und Buß- und Bettag 2027 damit bestätigt. Buß- und Bettag 2028 nur nachgerechnet.
  Einzelne Schulen dürfen bis zu sechs Ferientage anders legen: bei der Schule nachfragen.
- **01.12.** Zusammenspiel mit Gipfel & Gasse: Reise übergeben (Ziel, Unterkunft, Zeitraum für Reiseziele und
  Tagebuch), Merkliste als Reiseziele-Liste, Link einer Tour an einem Termin im Ablauf, Einfälle aus Gipfel & Gasse
  empfangen (Rückfrage, mit Koordinate); nach der Reise kommen Touren, km, Höhenmeter, Gipfel, Fotos und Tage aus
  Gipfel & Gasse in den Reiter Rückblick (`zenithora://rueckblick/…`, neue Meldung ersetzt den alten Stand). #11,
  dazu gipfel-und-gasse #134 (Bau 339); Kreuzprobe beider Seiten grün.
- **01.12.** Info-Feld der Karte lässt sich nach unten wegziehen; Links zu Gipfel & Gasse öffnen am Handy die App
  (gipfelundgasse://ort/…, im Android-Browser per intent-Link), ohne App die Web-Seite (#9, dazu gipfel-und-gasse
  #132). Thomas am 01.12. am Handy: beides funktioniert.
- **01.12.** Reise-Alltag: Countdown, Unterkunft, Ablauf mit Uhrzeiten (auch im Kalender), Wetterbericht für die
  Reisetage, Notrufnummern je Land, Suche über die Ideen, Sicherung als Datei. Falsche Hinweistexte zur Merkliste und
  zu Claude korrigiert (#7).
- **29.11.** Umzug aus dem Artifact: Code ohne Familieninhalte (#1), Supabase-Abgleich, Web-App und Android (#2),
  Anmeldung mit gmail/googlemail (#3), Fehlermeldung mit Adresse (#4), Anmeldelink öffnet die App (#5). Supabase-Konto,
  Inhalte und die eine Reise aus dem Artifact geladen; eigenes SMTP und Weiterleitung eingerichtet.

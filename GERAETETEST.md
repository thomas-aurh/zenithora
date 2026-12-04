# Zenithora: Gerätetest

Prüft auf echten Geräten, was bisher nur im Klicktest grün ist (offene Punkte in [STAND.md](STAND.md)). Gebraucht
werden: der PC mit der Web-App (https://thomas-aurh.github.io/zenithora/) und das Pixel mit der APK
([Zenithora.apk](https://github.com/thomas-aurh/zenithora/releases/download/neueste/Zenithora.apk)) und mit Gipfel &
Gasse ab Bau 339. Dauer etwa 30 bis 45 Minuten. Abschnitte einzeln abhaken geht; die Reihenfolge ist so gewählt, dass
nichts vorher Fehlendes stört.

Was nicht klappt, mit Abschnitt und Schritt notieren (z. B. „B3: PC zeigt die Änderung nicht“), dazu ein
Bildschirmfoto. Die Anzeige oben rechts in der App (Abgleich-Status) sagt oft schon, woran es liegt; am PC zeigt sie beim
Darüberfahren mit der Maus den Grund.

## A. Vorbereitung

- [ ] **A1** Pixel: aktuelle APK installieren (Link oben, über die alte drüber). Gipfel & Gasse auf dem neuesten Stand.
- [ ] **A2** PC: Web-App öffnen und einmal neu laden (Strg+F5), damit der neue Stand geladen ist.
- [ ] **A3** Beide Geräte: Oben rechts steht „✓ abgeglichen“. Beim ersten Start nach dem Update lädt jedes Gerät
  einmal alles neu, das dauert ein paar Sekunden.

## B. Abgleich zwischen PC und Handy

- [ ] **B1** Beide Geräte öffnen dieselbe Reise im Reiter **Packliste**.
- [ ] **B2** PC: einen Punkt abhaken. Handy: Der Haken erscheint nach wenigen Sekunden, ohne neu zu laden.
- [ ] **B3** Handy: einen anderen Punkt abhaken. PC: Der Haken erscheint; der vom PC bleibt.
- [ ] **B4** Offline-Fall: Handy in den Flugmodus. In der Packliste einen Punkt abhaken. Oben steht „offline, Stand vom … · 1
  Änderung wartet“.
- [ ] **B5** PC: einen anderen Punkt abhaken, dann den Browser-Tab mit Zenithora schließen.
- [ ] **B6** Handy: Flugmodus aus. Oben steht kurz „1 Änderung wird gesendet“, dann „✓ abgeglichen“.
- [ ] **B7** PC: Zenithora wieder öffnen. Der Haken vom Handy (B4) ist da. *Das ist der Fall, der vor dem 04.12.
  verloren gegangen wäre.*
- [ ] **B8** Claude Bescheid geben: Claude sieht in der Tabelle `dokumente` nach, ob `geaendert` (Gerätezeit) und
  `eingegangen` (Serverzeit) zum Ablauf passen.

## C. Anmeldung und Rücksprung in die App

- [ ] **C1** Handy: **Familie** → **Abmelden**.
- [ ] **C2** E-Mail eingeben, Code anfordern. Die E-Mail kommt innerhalb einer Minute.
- [ ] **C3** In der E-Mail am Handy auf den **Link** tippen (nicht den Code eintippen). Die Zenithora-App öffnet sich
  und ist angemeldet, nicht der Browser.
- [ ] **C4** Nach der Anmeldung sind Reisen und Packliste wieder da und oben steht „✓ abgeglichen“.

## D. Reise-Alltag am Handy

Für den Wetterbericht braucht es eine Reise, die in höchstens 15 Tagen beginnt. Dafür eine Test-Reise anlegen und
danach wieder löschen.

- [ ] **D1** **Ideen** → bei einer Idee **Als Reise planen**. Im Reiter **Überblick** bei **Von** ein Datum in drei
  Tagen, bei **Bis** zwei Tage später eintragen.
- [ ] **D2** Wetterbericht im Überblick: Tage mit Symbol, Höchst- und Tiefstwert und Regen-Wahrscheinlichkeit für
  den Ort der Idee. **Noch einmal** lädt neu.
- [ ] **D3** **Notfall in …** aufklappen und auf eine Nummer tippen: Das Telefon öffnet die Wähltaste mit der Nummer.
  **Nicht anrufen**, wieder schließen.
- [ ] **D4** **Familie** → **Sicherung** → **Als Datei speichern**. Die Datei landet auf dem Handy (Teilen oder
  Speichern).
- [ ] **D5** **Datei einlesen** → die Datei aus D4 wählen. Zenithora fragt, wie viele Einträge eingelesen werden;
  **Abbrechen** tippen, damit nichts überschrieben wird.
- [ ] **D6** Die Test-Reise aus D1 wieder löschen (**Überblick** → **Reise löschen**, bestätigen); PC: Sie verschwindet auch dort.

## E. Zusammenspiel mit Gipfel & Gasse am Pixel

- [ ] **E1** Zenithora: eine echte Reise mit Ziel öffnen, Reiter **Überblick** → **An Gipfel & Gasse**. Gipfel &
  Gasse öffnet sich als App (nicht im Browser) und fragt, ob es die Reiseziele-Liste und die Reise im Tagebuch anlegen
  soll. Ja.
- [ ] **E2** Dasselbe noch einmal: Gipfel & Gasse legt nichts doppelt an, sondern aktualisiert die Liste.
- [ ] **E3** Zenithora: **Merkliste** → **Merkliste an Gipfel & Gasse**. In Gipfel & Gasse erscheint die Liste
  „Zenithora – Merkliste“.
- [ ] **E4** Am PC im Browser die Web-Seite von Gipfel & Gasse öffnen (https://thomas-aurh.github.io/gipfel-und-gasse/),
  eine dort geplante Tour öffnen (keine GPX- oder aufgezeichnete Tour, da ist der Knopf gesperrt) und **🔗 Link**
  tippen; der Link liegt in der Zwischenablage. (In der App von Gipfel & Gasse ist der Knopf ausgeblendet.) Zenithora
  am PC: Reiter **Ablauf** → neuer Termin, den Link einfügen, speichern. Am Termin steht **Tour in Gipfel & Gasse**.
  Am Pixel in Zenithora darauf tippen: Die App Gipfel & Gasse öffnet sich mit derselben Strecke, neu berechnet als
  „Geteilte Tour“ (der Link trägt Wegpunkte und Profil, nicht den Namen).
- [ ] **E5** Gipfel & Gasse: an einem Ort oder in einer Reiseziele-Liste **✦ An Zenithora**. Zenithora öffnet sich
  und fragt „Einfall aus Gipfel & Gasse merken“. **Ja, merken**; der Einfall steht in der Merkliste.
- [ ] **E6** Gipfel & Gasse: an der Reise aus Zenithora im Tagebuch **↩ An Zenithora melden**. Zenithora öffnet den
  Reiter **Rückblick** und fragt nach der Übernahme. **Ja, übernehmen**; Touren, km und Höhenmeter stehen da.

## F. Zweite Person (wenn ein zweites Konto angelegt ist)

- [ ] **F1** Die zweite Person meldet sich auf ihrem Gerät an und sieht dieselben Reisen.
- [ ] **F2** Eine Stimme in der Merkliste von ihr erscheint auf dem eigenen Gerät mit ihrem Namen.

## Danach

Ergebnisse an Claude geben. Was klappt, kommt in STAND.md unter „Erledigt“, die offenen Punkte dazu fallen weg; was
nicht klappt, wird ein eigener Punkt.

# Zenithora

Familienurlaube planen: die nächsten Schulferien, eine geprüfte Sammlung von Urlaubsideen, eine gemeinsame Merkliste
zum Abstimmen (Eltern stimmen ab, das Kind vergibt Sterne), für jede gewählte Idee eine Reise mit To-dos, Packliste,
Buchungen und Budget, dazu eine große Karte mit Ideen, Anfahrt, Klima je Monat und Rückblick.

Für die Reise selbst: Countdown, Unterkunft mit Adresse und Check-in, ein Ablauf mit Uhrzeiten (kommt mit in den
Kalender), Wetterbericht für die Reisetage (Open-Meteo, ab 16 Tage vorher), Notrufnummern je Land, Suche über die
Ideen und eine Sicherung aller eigenen Daten als Datei zum Speichern und Einlesen.

Mit dem Tourenplaner [Gipfel & Gasse](https://github.com/thomas-aurh/gipfel-und-gasse): Orte, Touren, eine ganze Reise
(Ziel, Unterkunft, Zeitraum) und die Merkliste gehen per Link dorthin, am Handy direkt in die App; umgekehrt kommen Orte
von dort als Einfall zurück und nach der Reise Touren, Kilometer, Höhenmeter und Gipfel in den Rückblick. Format in
`src/js/97-uebergabe.js`.

Läuft als Web-App (am PC installierbar) und als Android-App. Die Daten einer Familie liegen in einer eigenen
Supabase-Datenbank hinter einer Anmeldung und werden zwischen den Geräten abgeglichen; ohne Netz arbeitet die App mit
der letzten Kopie weiter.

## Was hier liegt und was nicht

Das Repo ist öffentlich und enthält **keine Inhalte einer Familie**: keine Ideen, kein Profil, keine Vorlagen, kein
Klima je Idee, keine Reisen. Diese Inhalte lädt die App nach der Anmeldung aus Supabase (Tabelle `inhalte`). Für Tests
gibt es neutrale Beispielinhalte in `test/beispiel/`.

Eine Datenschutzprüfung (`werkzeuge/datenschutz.js`) lässt jede Prüfung scheitern, wenn ein Wort aus einer Sperrliste
im Repo auftaucht. Die Sperrliste steht selbst nie im Repo: in GitHub als Geheimnis `ZT_SPERRLISTE`, am eigenen
Rechner in `.sperrliste` (in `.gitignore`).

## Bauen und prüfen

```sh
npm ci
sh pruefen.sh                         # Daten, Bau ohne Inhalte, Syntax, Datenschutz
node build.js --beispiel              # mit Beispielinhalten bauen
node test/ui.js                       # Klicktest (Playwright; eigener Chrome über ZT_CHROME)
node build.js --inhalte <ordner>      # mit eigenen Inhalten bauen (nur lokal, nicht veröffentlichen)
```

Ergebnis: `dist/Zenithora.html`, eine einzige Datei (Leaflet eingebettet, läuft ohne Netz).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/seite.html`, `src/stil.css` | Seite und Stil |
| `src/js/00-kern.js` | Daten, Inhalte, Zustand, Speicher (`abo`, `setze`, `aendere`, `weg`) |
| `src/js/10-ideen.js` … `30-plan.js` | Ideen, Ferien, Vorschläge, Reisen, Reise-Alltag (`25-alltag.js`), Tagesplan |
| `src/js/40-karte.js`, `45-karte-mehr.js` | Karte (Leaflet) und Zusatzfunktionen |
| `src/js/90-start.js` | Familie, Bedienung, Start |
| `src/daten/` | öffentliche Daten: Ferientermine (Bayern), Kartendaten, Bahnhöfe und Flughäfen, große Städte |
| `test/beispiel/` | neutrale Beispielinhalte für Tests |
| `werkzeuge/` | Kartenwerkzeuge, Datenschutzprüfung |

## Quellen und Lizenzen

- Code: MIT (`LICENSE`). Leaflet: BSD-2 (`src/vendor/LEAFLET-LICENSE`).
- Kartendaten: Natural Earth (gemeinfrei), Seen und Flüsse aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL),
  Relief aus Terrain Tiles (Mapzen/AWS, Quellen in `src/daten/relief.json`).
- Bahnhöfe: Trainline stations (ODbL); Flughäfen: OurAirports (gemeinfrei).
- Online-Karte zur Laufzeit: OpenStreetMap-Kacheln (© OpenStreetMap-Mitwirkende), OpenTopoMap (CC-BY-SA).
- Ferientermine: Bayerisches Kultusministerium, KMK.
- Wetterbericht zur Laufzeit: Open-Meteo.com (CC BY 4.0). Notrufnummern (`src/daten/notfall.json`): Quellen in der Datei.

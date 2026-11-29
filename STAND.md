# Zenithora: Stand

Was Zenithora kann, steht im [README](README.md). Hier: was offen ist und wie es weitergeht.

## Offen

- **Abgleich zwischen zwei Geräten prüfen:** Web-App, APK, Supabase und Inhalte laufen seit 29.11.2026; die erste
  Anmeldung per Link am PC hat geklappt (Auth-Protokoll 29.11., 19:30). Offen: Handy anmelden, Haken auf einem Gerät
  setzen und auf dem anderen sehen.
- **Zweite Person:** Zugang per Einladung; dafür braucht es einen eigenen E-Mail-Versand (SMTP) im Supabase-Projekt.
- **Später:** Vereinigung mit Gipfel & Gasse (Tourenplaner, gleiche Technik).

## Entscheidungen

- **Öffentliches Repo ohne Familieninhalte** (29.11.): Ideen, Profil, Vorlagen und Klima je Idee liegen in Supabase,
  nicht hier. Sperrliste nur als Geheimnis bzw. lokale Datei.
- **Ohne Claude in der App** (29.11.): Tagesplan und Vorschläge von Claude erscheinen nur, wo eine Claude-Schnittstelle
  da ist; neue Ideen kommen über das Einspeisen in Supabase.
- **PC als installierbare Web-App statt .exe**, **Android über Capacitor** wie Gipfel & Gasse.
- **gmail.com = googlemail.com** (29.11.): Ist die eingegebene Schreibweise nicht freigeschaltet, fordert die App den
  Code für die andere an. Ein Konto gibt es je Person nur unter einer der beiden.
- **Anmeldelink öffnet die Android-App** (29.11.): Die App fordert den Link mit `zenithora://anmeldung` als Ziel an
  (Intent-Filter im Manifest, Plugin @capacitor/app). Die Adresse muss in Supabase unter Authentication → URL
  Configuration → Redirect URLs stehen, sonst leitet Supabase auf die Site URL (Web-App). Einfügen des Links geht weiter.

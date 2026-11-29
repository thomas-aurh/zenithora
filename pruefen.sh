#!/bin/sh
# Prüfung für GitHub und von Hand: Daten prüfen, bauen (ohne Inhalte, wie veröffentlicht), Syntax prüfen,
# Datenschutzprüfung (keine Familiendaten im öffentlichen Repo). Den Klicktest startet der Workflow danach
# (node build.js --beispiel && node test/ui.js).
set -e
cd "$(dirname "$0")"
node test/pruefe_daten.js
node test/sync_test.js
node build.js
node --check dist/check.js
node --check build.js
for f in werkzeuge/*.js test/*.js; do node --check "$f"; done
node werkzeuge/datenschutz.js
echo "Zenithora: Prüfung bestanden"

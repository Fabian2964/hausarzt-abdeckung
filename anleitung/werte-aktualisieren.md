# Werte aktualisieren

Auslöser: Der monatliche Lauf schlägt fehl oder `pruefenBis` in `docs/daten/werte.json` ist erreicht.

1. **KBV-Daten:** holt der monatliche Lauf selbst. Solange erst ein Teil der Tabellen das neue Jahr zeigt, bleibt alles unverändert. Bei „ABBRUCH“ Aufbau der Tabelle ansehen und `bauen.py` anpassen.
2. **Iges-Prognose:** nach einer neueren Studie suchen. `igesSitze`, `igesRueckgang`, `igesKreise` und die Quelle `iges` anpassen, Text in `app.js` (`zeigeAusblick`) prüfen.
3. **Tipps:** § 75 und § 76 SGB V sowie die Seite der Verbraucherzentrale lesen und die Texte in `index.html` vergleichen. `stand` und `abgerufen` in `quellen.json` anpassen.
4. **Kreise und Orte:** nach Gebietsreformen `eingang/` erneuern. Die Sonderregel für Hanau in `bauen.py` und `app.js` entfernen, sobald die KBV Hanau (06415) einzeln führt.
5. **Vergleichswerte:** in `tests/daten.test.mjs` die KBV-Mitteilung des neuen Jahres eintragen.
6. `stand` und `pruefenBis` in `werte.json` neu setzen, Tests laufen lassen.

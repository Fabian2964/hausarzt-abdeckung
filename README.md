# Hausarzt-Check

Ort eingeben und sehen, wie viele Menschen sich dort einen Hausarzt teilen, wie alt die Ärzte sind, wie es sich seit 2015 entwickelt hat und ob in der Nähe noch Platz für neue Ärzte ist. Statische Seite in `docs/`, ohne Server, Cookies oder Statistik.

## Daten

| Quelle | Inhalt | Format | Rhythmus | Lizenz |
|---|---|---|---|---|
| KBV I.1.1.8 | Arztdichte und Alter je Kreis, 2014 bis 2025 | xls | jährlich, Sommer | keine offene Lizenz, siehe unten |
| KBV I.1.1.3 | Altersgruppen bundesweit | xls | jährlich | wie oben |
| KBV I.1.2.4 | Versorgungsgrad je Planungsbereich | xls | jährlich, Mai | wie oben |
| KBV I.1.2.5 | freie Sitze je KV | xls | jährlich, Juli | wie oben |
| KBV I.1.2.6 | Beschlüsse zu Unterversorgung | xls | jährlich, Mai | wie oben |
| Destatis Gemeindeverzeichnis | Gemeinden, Einwohner | JSON aus dem Klinik-Check | jährlich | dl-de/by-2-0 |
| BKG | Kreisgrenzen, vereinfacht | JSON aus dem Kita-Check | jährlich | dl-de/by-2-0 |
| OpenStreetMap | Postleitzahlen | JSON aus dem Klinik-Check | von Hand | ODbL |

Stand, Abrufdatum und höchstes Alter je Quelle stehen in `docs/daten/quellen.json`. Handgepflegte Werte stehen in `docs/daten/werte.json`, siehe `anleitung/werte-aktualisieren.md`.

**Offener Punkt Lizenz:** Das KBV-Impressum schützt die Inhalte der Website. Die Seite nennt die Quelle und zeigt daraus gewonnene Werte, die Rohdateien liegen nicht im Repository. Eine Nachfrage bei der KBV zur Weiterverwendung steht aus.

## Bekannte Lücken

- Gezählt werden Personen, nicht Arbeitszeit.
- Die KBV-Tabelle nennt nur Namen der 985 Planungsbereiche. Die Orte dazu findet `bauen.py` über den Namen, Ausnahmen stehen in `eingang/bereich-orte.json`. Welche Gemeinde zu welchem Bereich gehört, ist nicht bekannt. Die Seite zeigt daher die nächstgelegenen Bereiche.
- Für 47 Kreise fehlt der Versorgungsgrad der Kinderärzte, weil die Region nicht eindeutig passt (darunter alle in Mecklenburg-Vorpommern, Sachsen und Thüringen).
- 2014 fehlt, weil die Altersspalte dort nicht beschriftet ist. Göttingen beginnt 2019, Eisenach gehört seit 2021 zum Wartburgkreis, Hanau zählt noch zum Main-Kinzig-Kreis.
- Fahrzeiten fehlen, weil keine frei nutzbare Quelle erreichbar war.

## Arbeiten

```sh
pip install -r werkzeuge/requirements.txt && npm ci
python3 werkzeuge/laden.py        # KBV-Tabellen nach .cache/
python3 werkzeuge/bauen.py        # docs/daten/ bauen, --liste zeigt die Ortszuordnung
python3 werkzeuge/vergleichen.py  # gegen die letzte Fassung prüfen
npm test && npm run test:browser
```

Ein monatlicher Lauf holt neue Daten, prüft alles und veröffentlicht nur bei Erfolg. Er schlägt auch fehl, wenn Daten oder Werte zu alt sind.

Als iframe meldet die Seite ihre Höhe: `{typ: "hausarzt-check:hoehe", hoehe}`.

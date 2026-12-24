"""Baut docs/daten/*.json aus den KBV-Tabellen in .cache/ und den Ortsdaten in eingang/.

Bricht ab, wenn sich der Aufbau der Tabellen geändert hat oder Werte unplausibel sind.
"""
import json
import math
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path

import xlrd

WURZEL = Path(__file__).resolve().parent.parent
CACHE = WURZEL / ".cache"
EINGANG = WURZEL / "eingang"
ZIEL = WURZEL / "docs" / "daten"

GRUPPEN = {
    "ha": {"namen": ("Hausärztliche Fachgruppen", "Hausärzte"), "typ": "Mittelbereich", "bedarf": "Hausärzte", "sitze": "Hausärzte"},
    "ka": {"namen": ("Kinderärzte",), "typ": "Kreisregion", "bedarf": "Kinder- und Jugendärzte", "sitze": "Kinderärzte"},
}
MERKMALE = {"ue65": "Anteil Ärzte >65 Jahre in %", "alter": "Durchschnitts-alter Ärzte", "angestellt": "Anteil angestellte Ärzte in %", "dichte": "Arztdichte (Ärzte je 100.000 EW)"}
KV_LAND = {"Schleswig-Holstein": "01", "Hamburg": "02", "Niedersachsen": "03", "Bremen": "04", "Nordrhein": "05", "Westfalen-Lippe": "05", "Hessen": "06", "Rheinland-Pfalz": "07", "Baden-Württemberg": "08", "Bayerns": "09", "Saarland": "10", "Berlin": "11", "Brandenburg": "12", "Mecklenburg-Vorpommern": "13", "Sachsen": "14", "Sachsen-Anhalt": "15", "Thüringen": "16"}
# Die KBV-Tabelle nennt kein Land. Die Bereiche stehen aber blockweise nach Land;
# hier steht jeweils der erste Eintrag eines Blocks.
BLOECKE = [("MB Elmshorn", "01"), ("Wittingen", "03"), ("Emmerich", "05"), ("Bad Arolsen", "06"), ("Betzdorf/Kirchen/Wissen", "07"), ("Bietigheim-Bissingen/Besigheim", "08"), ("Alzenau i. Unterfranken", "09"), ("Wadern", "10"), ("Pritzwalk - Wittstock", "12"), ("Grevesmühlen", "13"), ("Hoyerswerda", "14"), ("Stendal", "15"),
           ("MB Geesthacht_Schleswig H.", "01"), ("Hamburg", "02"), ("Lüneburg", "03"), ("Bremen", "04"), ("Hofgeismar", "06"), ("Neuwied", "07"), ("Ostalb 1 Aalen", "08"), ("Aschaffenburg Stadt", "09"), ("Berlin Sp St Ch", "11"), ("Hagenow", "13"), ("Döbeln", "14"), ("Magdeburg, Umland", "15"), ("Arnstadt", "16")]
# Bereiche, deren Name keinen Ort nennt oder anders heißt als die Gemeinde
ORT_FUER = json.loads((EINGANG / "bereich-orte.json").read_text("utf-8"))


KBV_QUELLEN = {"arztregister", "alter", "bedarf", "beschluesse"}
PRUEFLISTE = []


class Abbruch(Exception):
    pass


class NochNicht(Exception):
    """Die KBV hat erst einen Teil der Tabellen auf das neue Jahr umgestellt."""


def pruefe(bedingung, text):
    if not bedingung:
        raise Abbruch(text)


def oeffne(name):
    return xlrd.open_workbook(str(CACHE / f"{name}.xls"), logfile=open("/dev/null", "w"))


def schluessel(wert):
    return str(int(wert)).zfill(5)


def reihen():
    """Je Kreis, KV-Region und Arztgruppe die Jahreswerte ab 2015."""
    mappe = oeffne("I.1.1.8")
    kreise, regionen, jahre = {}, {}, []

    def merke(jahr, gruppe, typ, key, name, werte):
        if typ in ("Kreise", "Stadt- und Landkreise"):
            kreise.setdefault(schluessel(key), {}).setdefault(gruppe, {})[jahr] = werte
        elif typ == "KV-Region":
            regionen.setdefault(name, {}).setdefault(gruppe, {})[jahr] = werte

    alt = mappe.sheet_by_name("2014-2018")
    for i, jahr in enumerate(range(2014, 2019)):
        spalte = 4 + 7 * i
        pruefe(alt.cell_value(3, spalte) == jahr, f"Jahr {jahr} nicht an erwarteter Stelle")
        if jahr == 2014:  # Spalte zum Alter ist in der Quelle für 2014 nicht beschriftet
            continue
        pos = {alt.cell_value(4, spalte + j): spalte + j for j in range(7)}
        for r in range(5, alt.nrows):
            for g, d in GRUPPEN.items():
                if alt.cell_value(r, 3) in d["namen"]:
                    merke(jahr, g, alt.cell_value(r, 2), alt.cell_value(r, 0), alt.cell_value(r, 1), {k: alt.cell_value(r, pos[m]) for k, m in MERKMALE.items()})
        jahre.append(jahr)
    for blatt in mappe.sheets():
        if not blatt.name.isdigit():
            continue
        jahr = int(blatt.name)
        for g, d in GRUPPEN.items():
            pos = {blatt.cell_value(4, c): c for c in range(blatt.ncols) if blatt.cell_value(3, c) in d["namen"]}
            pruefe(set(MERKMALE.values()) <= set(pos), f"{jahr}: Spalten für {g} fehlen")
            for r in range(5, blatt.nrows):
                if blatt.cell_value(r, 2):
                    merke(jahr, g, blatt.cell_value(r, 2), blatt.cell_value(r, 0), blatt.cell_value(r, 1), {k: blatt.cell_value(r, pos[m]) for k, m in MERKMALE.items()})
        jahre.append(jahr)
    return kreise, regionen, sorted(jahre)


def bund():
    """Bundeswerte Hausärzte: Alter und Anteil über 65."""
    b = oeffne("I.1.1.3").sheet_by_index(0)
    start = {b.cell_value(3, c): c for c in range(b.ncols) if b.cell_value(3, c)}
    jahr = int(max(k for k in start if isinstance(k, float)))
    spalte = start[jahr]
    kopf = {b.cell_value(4, c): c for c in range(spalte, spalte + 6)}
    pruefe("über 65 Jahre" in kopf and "60 - 65 Jahre" in kopf, "Altersgruppen verschoben")
    zeile = {b.cell_value(r, 0): r for r in range(6, b.nrows)}
    ha, ka = zeile["Hausärztliche Fachgruppen"], next(r for n, r in zeile.items() if "Kinder" in str(n) and "rzte" in str(n))
    return jahr, {g: {"ue65": round(b.cell_value(z, kopf["über 65 Jahre"]), 1), "ab60": round(b.cell_value(z, kopf["über 65 Jahre"]) + b.cell_value(z, kopf["60 - 65 Jahre"]), 1)} for g, z in (("ha", ha), ("ka", ka))}


def freie_sitze():
    b = oeffne("I.1.2.5").sheet_by_index(0)
    pos = {}
    for g, d in GRUPPEN.items():
        pos[g] = next(c for c in range(b.ncols) if b.cell_value(4, c) == d["sitze"])
    return {b.cell_value(r, 0): {g: b.cell_value(r, c) for g, c in pos.items()} for r in range(7, b.nrows) if isinstance(b.cell_value(r, pos["ha"]), float)}, int(b.cell_value(5, 1))


def bereiche():
    """Versorgungsgrad und Beschlüsse je Planungsbereich."""
    v, u = oeffne("I.1.2.4").sheet_by_index(0), oeffne("I.1.2.6").sheet_by_index(0)
    ergebnis = {}
    for g, d in GRUPPEN.items():
        c = v.row_values(3).index(d["bedarf"])
        spalten = [i for i in range(u.ncols) if u.cell_value(1, i) == d["bedarf"]]
        kopf = {u.cell_value(2, i): i for i in spalten}
        pruefe({"Unterversorgung", "drohende Unterversorgung"} <= set(kopf), f"Beschlüsse für {g} fehlen")
        grade = [(v.cell_value(r, 1), v.cell_value(r, c)) for r in range(4, v.nrows) if v.cell_value(r, 0) == d["typ"]]
        beschluss = [(u.cell_value(r, 1), "u" if u.cell_value(r, kopf["Unterversorgung"]) == 1 else "d" if u.cell_value(r, kopf["drohende Unterversorgung"]) == 1 else "") for r in range(3, u.nrows) if u.cell_value(r, 0) == d["typ"]]
        # Beide Tabellen führen dieselben Bereiche; doppelte Namen über die Reihenfolge auflösen
        merker = {}
        for name, status in beschluss:
            merker.setdefault(name, []).append(status)
        liste = []
        for name, grad in grade:
            pruefe(merker.get(name), f"Kein Beschluss-Eintrag für {name}")
            liste.append((name, grad, merker[name].pop(0)))
        ergebnis[g] = liste
    return ergebnis


def glatt(text):
    text = re.sub(r"\(.*?\)", " ", text.lower().replace("st.", "sankt "))
    text = re.sub(r"\b(a|i|b|v|d|ob|der|im|in|am|an|bei|vorm|vom|wald|rübenberge|harz|ruhr|inn|lech|staffelsee|allgäu|oberbayern|tauber|berlin|allerheiligen)\b\.?", " ", text) if len(text.split()) > 1 else text
    return re.sub(r"[^a-zäöüß]", "", text)


def orte_finden(gemeinden):
    je_land = {}
    for name, kreis, lat, lon, ew in gemeinden:
        je_land.setdefault(kreis[:2], []).append((name, glatt(name.split(",")[0]), lat, lon, ew, kreis))

    def suche(land, teil):
        kandidaten = je_land.get(land, [])
        exakt = [g for g in kandidaten if g[0].split(",")[0].lower() == teil.lower()]
        treffer = exakt or [g for g in kandidaten if g[1] == glatt(teil)]
        if not treffer and len(glatt(teil)) > 3:
            treffer = [g for g in kandidaten if g[1].startswith(glatt(teil))]
        return max(treffer, key=lambda g: g[4]) if treffer else None
    return suche


ZUSATZ = re.compile(r"[ ,-]+(Stadt|Land|Umland|Nord|Süd|Ost|West)$")


def zerlege(name):
    kern = re.sub(r"^MB ", "", name).split("_")[0]
    kern = re.sub(r"^Ostalb \d ", "", kern)
    teile = [t.strip() for t in re.split(r"/|,| - ", kern)]
    return [ZUSATZ.sub("", t).strip() for t in teile if t and t not in ("Stadt", "Umland")]


def hausarzt_bereiche(liste, gemeinden):
    suche = orte_finden(gemeinden)
    anker = list(BLOECKE)
    land, aus, offen = None, [], []
    for name, grad, status in liste:
        if anker and (name == anker[0][0] or name.startswith("Berlin Sp St Ch") and anker[0][1] == "11"):
            land = anker.pop(0)[1]
        pruefe(land, "Erster Planungsbereich unerwartet")
        punkte = []
        for teil in ORT_FUER.get(f"{land}|{name}", {}).get("orte") or zerlege(name):
            t = suche(land, teil)
            if t:
                punkte.append([t[2], t[3], t[5], t[0]])
        PRUEFLISTE.append((land, name, [p[3] for p in punkte]))
        if not punkte:
            offen.append(f"{land}|{name}")
        anzeige = ORT_FUER.get(f"{land}|{name}", {}).get("name") or re.sub(r"^MB ", "", name).replace("_Schleswig H.", "").replace(" - ", "/")
        aus.append([anzeige, grad, status, [[a, b] for a, b, *_ in punkte], land, sorted({p[2] for p in punkte})])
    pruefe(not anker, f"Blöcke nicht gefunden: {anker}")
    return aus, offen


def kinderarzt_bereiche(liste, namen):
    """Kreisregionen den Kreisen zuordnen, nur wenn der Name eindeutig ist.

    In Mecklenburg-Vorpommern, Sachsen und Thüringen plant die KV teils in alten
    Kreisgrenzen. Dort zeigen wir keinen Versorgungsgrad für Kinderärzte.
    """
    def grund(s):
        s = re.sub(r"\(.*?\)|,.*", "", s.lower())
        return re.sub(r"[^a-zäöüß]", "", re.sub(r"\b(landkreis|kreis|stadt|region|regionalverband|stadtverband)\b", "", s))
    ziel = {}
    for i, name in namen.items():
        if i[:2] not in ("13", "14", "16"):
            ziel.setdefault(grund(name), {})["land" if name.startswith("Landkreis ") else "stadt"] = i
    treffer = {}
    for name, grad, status in liste:
        name = name.strip()
        for teil in name.split("/"):
            z = ziel.get(grund(teil), {})
            k = next(iter(z.values())) if len(z) == 1 else z.get("stadt" if "stadt" in teil.lower() else "land")
            if k and grad != "":
                treffer.setdefault(k, set()).add((grad, status, name))
    return {k: list(next(iter(v)))[:2] for k, v in treffer.items() if len(v) == 1}, [n for n in namen if len(treffer.get(n, ())) != 1]


def main():
    orte = json.loads((EINGANG / "orte.json").read_text("utf-8"))
    namen = json.loads((EINGANG / "kreise.json").read_text("utf-8"))
    kreise, regionen, jahre = reihen()
    letztes = jahre[-1]
    bund_jahr, bundwerte = bund()
    sitze, sitze_jahr = freie_sitze()
    grade_jahr, beschluss_jahr = (int(re.search(r"(\d{4})\s*$", str(oeffne(t).sheet_by_index(0).cell_value(0, 0)))[1]) for t in ("I.1.2.4", "I.1.2.6"))
    staende = [letztes, bund_jahr, sitze_jahr, grade_jahr, beschluss_jahr]
    if len(set(staende)) > 1:
        raise NochNicht(f"Stände von Regionen, Alter, freien Sitzen, Versorgungsgraden und Beschlüssen: {staende}")

    ew = Counter()
    for _, k, _, _, zahl in orte["gem"]:
        ew[k] += zahl
    # Hanau ist seit 2026 kreisfrei, die KBV zählt die Stadt für 2025 noch zum Main-Kinzig-Kreis
    ew["06435"] += ew.pop("06415", 0)
    aktuell = {k: v for k, v in kreise.items() if letztes in v.get("ha", {})}
    pruefe(len(aktuell) == 400, f"{len(aktuell)} statt 400 Kreise")
    pruefe(set(aktuell) == set(ew), f"Kreise passen nicht: {set(aktuell) ^ set(ew)}")

    b = bereiche()
    kinder, kinder_rest = kinderarzt_bereiche(b["ka"], {k: v for k, v in namen.items() if k in aktuell})
    haus, offen = hausarzt_bereiche(b["ha"], orte["gem"])

    ausgabe = []
    for k in sorted(aktuell):
        eintrag = {"id": k, "name": namen[k], "ew": ew[k]}
        for g in GRUPPEN:
            w = aktuell[k][g]
            for jahr, x in w.items():
                pruefe(0 <= x["dichte"] < 200 and 0 <= x["ue65"] <= 100, f"Unplausibel: {k} {g} {jahr} {x}")
            jetzt = w[letztes]
            eintrag[g] = {"d": jetzt["dichte"], "u": jetzt["ue65"], "a": jetzt["alter"], "an": jetzt["angestellt"], "r": [w[j]["dichte"] if j in w else None for j in jahre]}
        if k in kinder:
            eintrag["ka"]["vg"], eintrag["ka"]["st"] = kinder[k]
        ausgabe.append(eintrag)

    def gewichtet(g, i):
        return round(sum(e[g]["r"][i] * e["ew"] for e in ausgabe if e[g]["r"][i]) / sum(e["ew"] for e in ausgabe if e[g]["r"][i]), 1)

    laender = {}
    for kv, w in regionen.items():
        eintrag = laender.setdefault(KV_LAND[kv], {"kv": [], "frei": {"ha": 0, "ka": 0}})
        eintrag["kv"].append({"name": kv.removesuffix("s") if kv == "Bayerns" else kv, "ha": w["ha"][letztes]["dichte"], "ka": w["ka"][letztes]["dichte"]})
        for g in GRUPPEN:
            eintrag["frei"][g] += sitze[kv][g]
    pruefe(len(laender) == 16, "Nicht alle Länder")
    gesamt = next(v for n, v in sitze.items() if n.startswith("Bundesgebiet"))
    for g in GRUPPEN:
        pruefe(abs(sum(l["frei"][g] for l in laender.values()) - gesamt[g]) < 0.01, "Summe der freien Sitze stimmt nicht")

    deutschland = {"ew": sum(ew.values()), "frei": gesamt}
    for g in GRUPPEN:
        deutschland[g] = {"d": gewichtet(g, -1), "r": [gewichtet(g, i) for i in range(len(jahre))], **bundwerte[g]}
    status = Counter(x[2] for x in haus)
    deutschland["bereiche"] = {"alle": len(haus), "unter": status["u"], "droht": status["d"], "unter100": sum(x[1] < 100 for x in haus), "offen": sum(x[1] < 110 for x in haus)}

    ZIEL.mkdir(parents=True, exist_ok=True)
    def schreibe(name, daten):
        (ZIEL / name).write_text(json.dumps(daten, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")
    schreibe("kreise.json", {"stand": f"{letztes}-12-31", "jahre": jahre, "de": deutschland, "laender": laender, "kreise": ausgabe})
    schreibe("bereiche.json", [x for x in haus])
    index = {e["id"]: i for i, e in enumerate(ausgabe)}
    gem = [[n, index["06435" if k == "06415" else k], la, lo, z] for n, k, la, lo, z in orte["gem"]]
    schreibe("orte.json", {"gem": gem, "plz": orte["plz"]})
    schreibe("karte.json", json.loads((EINGANG / "karte.json").read_text("utf-8")))
    quellen = json.loads((ZIEL / "quellen.json").read_text("utf-8"))
    for q in quellen:
        if q["id"] in KBV_QUELLEN and q["stand"] != f"{letztes}-12-31":
            q["stand"], q["abgerufen"] = f"{letztes}-12-31", date.today().isoformat()
    (ZIEL / "quellen.json").write_text(json.dumps(quellen, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print("Deutschland", deutschland)
    print("Bereiche ohne Ort", len(offen), offen)
    print("Kinderarzt-Regionen zugeordnet", len(kinder), "ohne", len(kinder_rest))
    if "--liste" in sys.argv:
        for land, name, gefunden in PRUEFLISTE:
            print(land, name, "->", gefunden)
    pruefe(len(offen) == 0, "Planungsbereiche ohne Ort, bitte eingang/bereich-orte.json ergänzen")


if __name__ == "__main__":
    try:
        main()
    except NochNicht as e:
        print(f"Daten bleiben unverändert. {e}")
    except Abbruch as e:
        sys.exit(f"ABBRUCH: {e}")

"""Vergleicht neu gebaute Daten mit der zuletzt eingecheckten Fassung und bricht bei Einbrüchen ab."""
import json
import subprocess
import sys
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent


def maengel(alt, neu, bereiche_alt, bereiche_neu):
    liste = []
    if neu["stand"] < alt["stand"]:
        liste.append(f"Stand älter geworden: {neu['stand']} statt {alt['stand']}")
    if len(neu["kreise"]) < len(alt["kreise"]):
        liste.append("Kreise fehlen")
    if abs(len(bereiche_neu) / len(bereiche_alt) - 1) > 0.05:
        liste.append(f"{len(bereiche_neu)} statt {len(bereiche_alt)} Planungsbereiche")
    vorher = {k["id"]: k for k in alt["kreise"]}
    for g, grenze in (("ha", 0.08), ("ka", 0.12)):
        if abs(neu["de"][g]["d"] / alt["de"][g]["d"] - 1) > grenze:
            liste.append(f"Bundeswert {g} springt")
    for k in neu["kreise"]:
        a = vorher.get(k["id"])
        if a and abs(k["ha"]["d"] / a["ha"]["d"] - 1) > 0.25:
            liste.append(f"{k['name']}: Arztdichte springt von {a['ha']['d']} auf {k['ha']['d']}")
    return liste


def alt(name):
    return json.loads(subprocess.run(["git", "show", f"HEAD:docs/daten/{name}.json"], cwd=WURZEL, check=True, capture_output=True).stdout)


def neu(name):
    return json.loads((WURZEL / "docs" / "daten" / f"{name}.json").read_text("utf-8"))


if __name__ == "__main__":
    fehler = maengel(alt("kreise"), neu("kreise"), alt("bereiche"), neu("bereiche"))
    if fehler:
        sys.exit("ABBRUCH:\n" + "\n".join(fehler))
    print("Vergleich in Ordnung")

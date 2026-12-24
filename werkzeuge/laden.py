"""Lädt die KBV-Tabellen nach .cache/. Rohdateien gehören nicht ins Repository."""
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

CACHE = Path(__file__).resolve().parent.parent / ".cache"
URL = "https://www.kbv.de/health-data/download-excel"
TABELLEN = ["I.1.1.3", "I.1.1.8", "I.1.2.4", "I.1.2.5", "I.1.2.6"]
XLS = b"\xd0\xcf\x11\xe0"


def lade(tabelle, versuche=4):
    daten = urllib.parse.urlencode({"reportId": tabelle, "far": "1,1,1,1"}).encode()
    for n in range(versuche):
        try:
            with urllib.request.urlopen(urllib.request.Request(URL, daten), timeout=90) as antwort:
                inhalt = antwort.read()
            if not inhalt.startswith(XLS):
                sys.exit(f"ABBRUCH: {tabelle} ist keine Excel-Datei mehr")
            return inhalt
        except (urllib.error.URLError, TimeoutError) as fehler:
            if n == versuche - 1:
                sys.exit(f"ABBRUCH: {tabelle} nicht ladbar: {fehler}")
            time.sleep(5 * 3 ** n)


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    for t in TABELLEN:
        inhalt = lade(t)
        (CACHE / f"{t}.xls").write_bytes(inhalt)
        print(t, len(inhalt))
        time.sleep(2)

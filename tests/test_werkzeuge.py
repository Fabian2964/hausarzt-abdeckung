"""Tests mit erfundenen Daten, ohne Netz."""
import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "werkzeuge"))
import bauen  # noqa: E402
import vergleichen  # noqa: E402


class Bauen(unittest.TestCase):
    def test_bereichsnamen_zerlegen(self):
        self.assertEqual(bauen.zerlege("MB Aheim"), ["Aheim"])
        self.assertEqual(bauen.zerlege("Aheim/Bestadt"), ["Aheim", "Bestadt"])
        self.assertEqual(bauen.zerlege("Aheim, Umland"), ["Aheim"])

    def test_ort_finden_nimmt_richtiges_land_und_groessten_ort(self):
        suche = bauen.orte_finden([["Aheim", "05001", 1, 1, 10], ["Aheim", "09001", 2, 2, 99], ["Aheim, Stadt", "05002", 3, 3, 20]])
        self.assertEqual(suche("05", "Aheim")[5], "05002")
        self.assertIsNone(suche("07", "Aheim"))

    def test_kinderarzt_nur_bei_eindeutigem_namen(self):
        namen = {"05001": "Kreis Aheim", "09001": "Landkreis Bestadt", "09002": "Bestadt", "14001": "Landkreis Cedorf"}
        treffer, rest = bauen.kinderarzt_bereiche([("Aheim, Kreis", 95.0, ""), ("Bestadt, Stadt", 120.0, ""), ("Cedorf", 90.0, "")], namen)
        self.assertEqual(treffer["05001"], [95.0, ""])
        self.assertEqual(treffer["09002"], [120.0, ""])
        self.assertIn("14001", rest)

    def test_abbruch(self):
        with self.assertRaises(bauen.Abbruch):
            bauen.pruefe(False, "geändert")


class Vergleichen(unittest.TestCase):
    alt = {"stand": "2025-12-31", "de": {"ha": {"d": 67}, "ka": {"d": 10}}, "kreise": [{"id": "1", "name": "A", "ha": {"d": 60}}, {"id": "2", "name": "B", "ha": {"d": 70}}]}

    def pruefe(self, aendern, erwartet, bereiche=100):
        neu = copy.deepcopy(self.alt)
        aendern(neu)
        self.assertEqual(len(vergleichen.maengel(self.alt, neu, [0] * 100, [0] * bereiche)), erwartet)

    def test_unveraendert(self):
        self.pruefe(lambda n: None, 0)

    def test_fehler_werden_erkannt(self):
        self.pruefe(lambda n: n.update(stand="2024-12-31"), 1)
        self.pruefe(lambda n: n["kreise"].pop(), 1)
        self.pruefe(lambda n: n["kreise"][0]["ha"].update(d=20), 1)
        self.pruefe(lambda n: n["de"]["ha"].update(d=30), 1)
        self.pruefe(lambda n: None, 1, bereiche=50)


if __name__ == "__main__":
    unittest.main()

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { alterMonate, ueberfaellig, zuAlt } from "../docs/aktuell.js";
import { mittel } from "../docs/rechnen.js";

const lies = n => JSON.parse(readFileSync(new URL(`../docs/daten/${n}.json`, import.meta.url)));
const daten = lies("kreise"), quellen = lies("quellen"), werte = lies("werte"), bereiche = lies("bereiche"), karte = lies("karte"), orte = lies("orte");

test("Quellen sind vollständig und nicht zu alt", () => {
  for (const q of quellen) {
    for (const f of ["id", "name", "url", "rolle", "stand", "abgerufen", "rhythmus", "hoechstalterMonate"]) assert.ok(q[f], `${q.id}: ${f}`);
    assert.ok(q.lizenz.name && q.lizenz.url, q.id);
    assert.ok(!zuAlt(q), `${q.id} ist ${alterMonate(q.stand)} Monate alt`);
    if (q.rolle === "Hauptdaten") assert.ok(q.hoechstalterMonate <= 24, q.id);
  }
});
test("Jeder Wert hat eine bekannte Quelle, Prüftermin nicht überfällig", () => {
  const ids = new Set(quellen.map(q => q.id));
  for (const [n, w] of Object.entries(werte.werte)) assert.ok(w.quellen.length && w.quellen.every(q => ids.has(q)), n);
  assert.ok(!ueberfaellig(werte.pruefenBis), "docs/werte-aktualisieren.md durchgehen");
});
test("400 Kreise, alle auf der Karte, alle Orte zugeordnet", () => {
  assert.equal(daten.kreise.length, 400);
  const auf = new Set(karte.map(k => k.id));
  for (const k of daten.kreise) {
    assert.ok(auf.has(k.id), k.name);
    assert.equal(k.ha.r.length, daten.jahre.length);
    assert.equal(k.ha.r.at(-1), k.ha.d);
  }
  assert.ok(orte.gem.every(g => daten.kreise[g[1]]) && orte.plz.every(p => orte.gem[p[1]]));
  assert.ok(bereiche.every(b => b[3].length && b[1] > 0));
});
// Externe Vergleichswerte, nur für den Stand 2025
const nur2025 = { skip: daten.stand !== "2025-12-31" };
test("Zahl der Hausärzte passt zur KBV-Mitteilung: 55.778 im Jahr 2025", nur2025, () => {
  // https://www.kbv.de/presse/pressemitteilungen/2026/kritischer-trend-setzt-sich-fort-mehr-aerzte-und-trotzdem-weniger-zeit
  assert.ok(Math.abs(mittel(daten.kreise, "ha") * daten.de.ew / 1e5 / 55778 - 1) < 0.01);
});
test("Freie Hausarztsitze passen zur KBV-Mitteilung: etwa 5.000", nur2025, () => {
  assert.ok(Math.abs(daten.de.frei.ha - 5000) < 500);
});

import assert from "node:assert/strict";
import test from "node:test";
import { besserVersorgt, gerundet, jeArzt, kuenftigeDichte, km, lage, naechste, rangliste, stufe, suche, suchindex, trend } from "../docs/rechnen.js";

const kreis = (id, name, d, r, u = 10) => ({ id, name, ew: 100000, ha: { d, u, r } });
const kreise = [kreis("01001", "Landkreis Au", 50, [60, 50], 30), kreis("01002", "Bühl", 80, [80, 80]), kreis("02001", "Cham", 100, [null, 100])];

test("Einwohner je Arzt und Rundung", () => {
  assert.equal(jeArzt(50), 2000);
  assert.equal(gerundet(1494.7), 1490);
  assert.equal(gerundet(9708), 9700);
});
test("Trend braucht einen vollständigen Verlauf", () => {
  assert.equal(Math.round(trend(kreise[0].ha)), -17);
  assert.equal(trend(kreise[2].ha), null);
});
test("Klassen: 4 ist immer die knappste", () => {
  assert.equal(stufe(1249, "ha", "dichte"), 0);
  assert.equal(stufe(1700, "ha", "dichte"), 4);
  assert.equal(stufe(-11, "ha", "trend"), 4);
  assert.equal(stufe(6, "ha", "trend"), 0);
  assert.equal(stufe(null, "ha", "trend"), null);
});
test("Rang unter den übrigen Kreisen", () => {
  assert.equal(besserVersorgt(kreise, kreise[0], "ha"), 1);
  assert.equal(besserVersorgt(kreise, kreise[2], "ha"), 0);
});
test("Blick nach vorn", () => {
  assert.equal(kuenftigeDichte(80, 25, 1), 80);
  assert.equal(kuenftigeDichte(80, 25, 0), 60);
  assert.equal(kuenftigeDichte(80, 25, 0.5), 70);
});
test("Entfernung: Berlin bis München rund 504 km", () => {
  assert.ok(Math.abs(km(52.517, 13.389, 48.137, 11.576) - 504) < 3);
});
test("Nächste Bereiche, mehrteilige Bereiche nach dem nächsten Ort", () => {
  const b = [["A", 90, "", [[50, 8]]], ["B/C", 90, "", [[53, 8], [50.1, 8]]], ["D", 90, "", [[51, 8]]]];
  assert.deepEqual(naechste(b, 50, 8, 2).map(x => x.b[0]), ["A", "B/C"]);
});
test("Lage: Beschluss geht vor, ab 110 Prozent gesperrt", () => {
  assert.equal(lage(112, "d")[1], "Unterversorgung droht");
  assert.equal(lage(110, "")[0], "voll");
  assert.equal(lage(109.9, "")[0], "offen");
});
test("Rangliste nach Land und Maß", () => {
  assert.deepEqual(rangliste(kreise, "ha", "dichte").map(k => k.name), ["Landkreis Au", "Bühl", "Cham"]);
  assert.deepEqual(rangliste(kreise, "ha", "trend").map(k => k.name), ["Landkreis Au", "Bühl"]);
  assert.equal(rangliste(kreise, "ha", "dichte", "02").length, 1);
});
test("Suche nach Ort, Umlaut, Kreis und Postleitzahl", () => {
  const orte = { gem: [["Bühl", 1, 48, 8, 500], ["Cham", 2, 49, 12, 900], ["Bad Chamdorf", 0, 49, 12, 9000]], plz: [["01234", 0, 48, 8], ["01299", 1, 49, 12]] };
  const index = suchindex(orte, kreise), finde = t => suche(t, index, orte.plz, orte.gem).map(x => x.name);
  assert.deepEqual(finde("buhl"), ["Bühl"]);
  assert.deepEqual(finde("cham"), ["Cham", "Bad Chamdorf"]);
  assert.deepEqual(finde("landkreis au"), ["Landkreis Au"]);
  assert.deepEqual(finde("0129"), ["01299 Cham"]);
  assert.deepEqual(finde("x"), []);
});

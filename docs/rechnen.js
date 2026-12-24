// Reine Rechenfunktionen, ohne Zugriff auf die Seite. Getestet in tests/rechnen.test.mjs.
export const LAENDER = { "01": "Schleswig-Holstein", "02": "Hamburg", "03": "Niedersachsen", "04": "Bremen", "05": "Nordrhein-Westfalen", "06": "Hessen", "07": "Rheinland-Pfalz", "08": "Baden-Württemberg", "09": "Bayern", "10": "Saarland", "11": "Berlin", "12": "Brandenburg", "13": "Mecklenburg-Vorpommern", "14": "Sachsen", "15": "Sachsen-Anhalt", "16": "Thüringen" };

// Klassengrenzen der Karte, von gut versorgt zu knapp
export const STUFEN = {
  ha: { dichte: [1250, 1400, 1550, 1700], alter: [10, 15, 20, 25], trend: [5, 0, -5, -10] },
  ka: { dichte: [6500, 8500, 11000, 14000], trend: [20, 10, 0, -10] },
};

export const jeArzt = dichte => 100000 / dichte;

/** Auf 10 (Hausärzte) oder 100 (Kinderärzte) gerundet, damit die Zahl nicht genauer wirkt als die Quelle. */
export const gerundet = n => n >= 3000 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10;

/** Veränderung der Arztdichte in Prozent vom ersten Jahr bis heute; null, wenn der Verlauf nicht vollständig ist. */
export const trend = k => k.r[0] ? (k.r.at(-1) / k.r[0] - 1) * 100 : null;

export function masszahl(kreis, gruppe, mass) {
  const k = kreis[gruppe];
  return mass === "dichte" ? jeArzt(k.d) : mass === "alter" ? k.u : trend(k);
}

export function stufe(wert, gruppe, mass) {
  if (wert === null) return null;
  const grenzen = STUFEN[gruppe][mass];
  return grenzen.filter(g => mass === "trend" ? wert < g : wert >= g).length;
}

/** Anteil der übrigen Kreise, die besser versorgt sind, von 0 bis 1. */
export function besserVersorgt(kreise, kreis, gruppe) {
  return kreise.filter(k => k[gruppe].d > kreis[gruppe].d).length / (kreise.length - 1);
}

/** Dichte, wenn alle über 65 aufhören und der Anteil `nachfolge` (0 bis 1) ersetzt wird. */
export const kuenftigeDichte = (dichte, ueber65, nachfolge) => dichte * (1 - ueber65 / 100 * (1 - nachfolge));

export function mittel(kreise, gruppe) {
  const ew = kreise.reduce((s, k) => s + k.ew, 0);
  return kreise.reduce((s, k) => s + k[gruppe].d * k.ew, 0) / ew;
}

export function km(a, b, c, d) {
  const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Nächste Planungsbereiche zu einem Punkt. Alle Bereiche mit demselben Ort bleiben zusammen. */
export function naechste(bereiche, lat, lon, anzahl = 4) {
  const alle = bereiche.map(b => ({ b, km: Math.min(...b[3].map(p => km(lat, lon, p[0], p[1]))) })).sort((x, y) => x.km - y.km);
  const grenze = alle[anzahl - 1]?.km ?? Infinity;
  return alle.filter(x => x.km <= grenze + 0.01);
}

export function lage(grad, status) {
  if (status === "u") return ["knapp", "Unterversorgt"];
  if (status === "d") return ["knapp", "Unterversorgung droht"];
  if (grad >= 110) return ["voll", "In der Regel keine neuen Sitze"];
  return grad < 100 ? ["offen", "Unter dem Soll, neue Sitze möglich"] : ["offen", "Soll erreicht, neue Sitze möglich"];
}

export function rangliste(kreise, gruppe, mass, land = "", anzahl = 10) {
  return kreise.filter(k => k.id.startsWith(land) && masszahl(k, gruppe, mass) !== null)
    .sort((a, b) => (masszahl(b, gruppe, mass) - masszahl(a, gruppe, mass)) * (mass === "trend" ? -1 : 1)).slice(0, anzahl);
}

const falte = s => s.toLowerCase().replaceAll("ß", "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export function suchindex(orte, kreise) {
  return [
    ...orte.gem.map(([name, k, lat, lon, ew]) => ({ name, k, lat, lon, ew, s: falte(name) })),
    ...kreise.filter(k => k.name.startsWith("Landkreis ") || !orte.gem.some(g => g[0].split(",")[0] === k.name)).map(k => ({ name: k.name, kreis: true, k: kreise.indexOf(k), ew: k.ew, s: falte(k.name) })),
  ];
}

export function suche(text, index, plz, gem, max = 7) {
  const roh = text.trim();
  if (/^\d{2,5}$/.test(roh)) {
    return plz.filter(p => p[0].startsWith(roh)).slice(0, max).map(([p, g, lat, lon]) => ({ name: `${p} ${gem[g][0]}`, k: gem[g][1], lat, lon }));
  }
  const q = falte(roh);
  if (q.length < 2) return [];
  const guete = e => e.s === q ? 0 : e.s.startsWith(q) ? 1 : e.s.includes(` ${q}`) ? 2 : 9;
  return index.map(e => [guete(e), e]).filter(x => x[0] < 9).sort((a, b) => (a[0] > 1) - (b[0] > 1) || b[1].ew - a[1].ew || a[0] - b[0]).slice(0, max).map(x => x[1]);
}

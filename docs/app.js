import { standText, ueberfaellig, zuAlt } from "./aktuell.js";
import { LAENDER, STUFEN, besserVersorgt, gerundet, jeArzt, km, kuenftigeDichte, lage, masszahl, mittel, naechste, rangliste, stufe, suche, suchindex, trend } from "./rechnen.js";

const $ = id => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";
const el = (tag, text, klasse) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (klasse) e.className = klasse; return e; };
const svg = (tag, attribute, text) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attribute)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };
const zahl = (n, stellen = 0) => n.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
const prozent = n => `${n > 0 ? "+" : n < 0 ? "−" : ""}${zahl(Math.abs(n))} %`;
const teiler = d => zahl(gerundet(jeArzt(d)));

const WORT = { ha: { eins: "eine Hausärztin oder einen Hausarzt", kurz: "Hausarzt", viele: "Hausärzte" }, ka: { eins: "eine Kinderärztin oder einen Kinderarzt", kurz: "Kinderarzt", viele: "Kinderärzte" } };
const LEGENDE = { dichte: (g, i, s) => i ? `ab ${zahl(s[i - 1])}` : `unter ${zahl(s[0])}`, alter: (g, i, s) => i ? `ab ${s[i - 1]} %` : `unter ${s[0]} %`, trend: (g, i, s) => i ? `unter ${prozent(s[i - 1])}` : `ab ${prozent(s[0])}` };
const TITEL = { dichte: g => `Einwohner je ${WORT[g].kurz}`, alter: g => `Anteil der ${WORT[g].viele} über 65`, trend: () => "Veränderung der Arztdichte seit 2015" };

let daten, werte, quellen, orte, bereiche, karte, index;
let ort = null, treffer = [], aktiv = -1;
const wahl = name => document.querySelector(`input[name=${name}]:checked`).value;
const imKreis = name => /^(Region|Städteregion) /.test(name) ? `in der ${name}` : /kreis\b|^Regionalverband/i.test(name) ? `im ${name.replace(/scher Kreis/, "schen Kreis")}` : `in ${name}`;
const HELLER = { dichte: "knapper", alter: "mehr Ältere", trend: "größer der Rückgang" };
// Bei weniger als zehn Ärzten sagen Anteile nichts aus und könnten einzelne Personen zeigen.
const zuKlein = (k, g) => k[g].d * k.ew / 1e5 < 9.5;
const kreis = () => ort && daten.kreise[ort.k];
const wertText = (k, g, mass) => mass === "dichte" ? teiler(k[g].d) : mass === "alter" ? `${zahl(k[g].u)} %` : trend(k[g]) === null ? "kein Vergleich" : prozent(Math.round(trend(k[g])));

async function lade(datei) {
  const antwort = await fetch(`daten/${datei}.json`);
  if (!antwort.ok) throw new Error(`${datei}: ${antwort.status}`);
  return antwort.json();
}

/* Suche */
function schliesse() {
  $("treffer").hidden = true; aktiv = -1;
  $("ort").setAttribute("aria-expanded", "false"); $("ort").removeAttribute("aria-activedescendant");
}
function markiere(i) {
  aktiv = i;
  [...$("treffer").children].forEach((li, j) => { li.setAttribute("aria-selected", String(i === j)); if (i === j) li.scrollIntoView({ block: "nearest" }); });
  $("ort").setAttribute("aria-activedescendant", `t${i}`);
}
function schlageVor() {
  const text = $("ort").value;
  treffer = suche(text, index, orte.plz, orte.gem);
  aktiv = -1;
  $("suche-status").textContent = !treffer.length && text.trim().length > 2 ? "Kein Ort gefunden. Bitte Schreibweise prüfen." : "";
  $("treffer").replaceChildren(...treffer.map((t, i) => {
    const li = el("li"), k = daten.kreise[t.k];
    li.id = `t${i}`; li.setAttribute("role", "option"); li.setAttribute("aria-selected", "false");
    li.append(el("span", t.name), el("small", t.kreis || k.name === t.name ? LAENDER[k.id.slice(0, 2)] : k.name));
    li.addEventListener("pointerdown", e => { e.preventDefault(); uebernimm(t); $("ort").blur(); });
    return li;
  }));
  $("treffer").hidden = !treffer.length;
  $("ort").setAttribute("aria-expanded", String(!!treffer.length));
}
function uebernimm(t) {
  ort = t; $("ort").value = t.name; schliesse(); $("suche-status").textContent = "";
  history.replaceState(null, "", `#kreis-${kreis().id}`);
  zeige();
}
const waehleKreis = i => uebernimm({ name: daten.kreise[i].name, k: i, kreis: true });

/* Bausteine */
function balken(ziel, zeilen, max) {
  $(ziel).replaceChildren(...zeilen.map(z => {
    const li = el("li", undefined, z.eigen ? "eigen" : ""), b = el(z.klick ? "button" : "div"), spur = el("span", undefined, "spur"), s = el("span");
    if (z.klick) { b.type = "button"; b.addEventListener("click", z.klick); }
    s.style.width = `${z.wert / max * 100}%`; spur.append(s);
    b.append(el("span", z.name, "name"), el("strong", z.text), spur); li.append(b);
    return li;
  }));
}
function zeichneVerlauf(g, k) {
  const feld = $("verlauf"), B = Math.max(280, feld.clientWidth || 480), H = 210, l = 8, r = 74, o = 20, u = 28;
  const reihen = [[daten.de[g].r, "bund", "Deutschland"], [k[g].r, "hier", "hier"]].map(([w, c, n]) => [w.map(d => d && jeArzt(d)), c, n]);
  const alle = reihen.flatMap(x => x[0]).filter(Boolean), mi = Math.min(...alle), ma = Math.max(...alle), rand = (ma - mi) * .12 || 1;
  const x = i => l + i / (daten.jahre.length - 1) * (B - l - r), y = v => H - u - (v - mi + rand) / (ma - mi + 2 * rand) * (H - o - u);
  feld.setAttribute("viewBox", `0 0 ${B} ${H}`); feld.replaceChildren();
  feld.append(svg("line", { x1: l, x2: B - r, y1: H - u, y2: H - u, class: "achse" }));
  daten.jahre.forEach((j, i) => (i % 5 === 0) && feld.append(svg("text", { x: x(i), y: H - 8, "text-anchor": i ? "middle" : "start" }, String(j))));
  const enden = reihen.map(([w]) => y(w.at(-1)));
  if (Math.abs(enden[0] - enden[1]) < 17) { const m = (enden[0] + enden[1]) / 2, s = enden[0] <= enden[1] ? -1 : 1; enden[0] = m + 9 * s; enden[1] = m - 9 * s; }
  reihen.forEach(([w, c], n) => {
    const p = w.map((v, i) => v && `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).filter(Boolean);
    feld.append(svg("path", { d: `M${p.join("L")}`, class: c }), svg("circle", { cx: x(w.length - 1), cy: y(w.at(-1)), r: 4.5, class: c }));
    feld.append(svg("text", { x: B - r + 10, y: enden[n] + 4, class: `t-${c}` }, zahl(gerundet(w.at(-1)))));
  });
  daten.jahre.forEach((j, i) => {
    const flaeche = svg("rect", { x: x(i) - (B - l - r) / 20, y: 0, width: (B - l - r) / 10, height: H - u, class: "zeiger" });
    flaeche.append(svg("title", {}, `${j}: ${reihen[1][0][i] ? zahl(gerundet(reihen[1][0][i])) : "keine Daten"} hier, ${zahl(gerundet(reihen[0][0][i]))} im Schnitt`));
    feld.append(flaeche);
  });
  feld.setAttribute("aria-label", `Einwohner je ${WORT[g].kurz}, ${daten.jahre[0]} bis ${daten.jahre.at(-1)}. ${k.name}: zuletzt ${teiler(k[g].d)}. Deutschland: zuletzt ${teiler(daten.de[g].d)}.`);
}

/* Karte */
function baueKarte() {
  const grenzen = karte.find(x => x.id === "grenzen"), feld = $("landkarte");
  feld.setAttribute("viewBox", "-8 -8 1616 2177");
  const nr = Object.fromEntries(daten.kreise.map((k, i) => [k.id, i]));
  nr["06415"] = nr["06435"];
  for (const f of karte) {
    if (f === grenzen) continue;
    feld.append(svg("path", { d: f.d, "data-i": nr[f.id] }));
  }
  feld.append(svg("path", { d: grenzen.d, class: "grenzen" }), svg("path", { d: "", id: "umriss" }));
  feld.addEventListener("click", e => { const i = e.target.dataset.i; if (i !== undefined) waehleKreis(Number(i)); });
  feld.addEventListener("pointermove", e => { const i = e.target.dataset.i; if (i !== undefined && e.pointerType === "mouse") kartenzeile(daten.kreise[i]); });
  feld.addEventListener("pointerleave", () => kartenzeile());
}
function kartenzeile(k = kreis()) {
  $("kartenzeile").textContent = k ? `${k.name}: ${wertText(k, wahl("gruppe"), wahl("mass"))}` : `Je heller, desto ${HELLER[wahl("mass")]}. Tippen Sie auf einen Kreis.`;
}
function faerbe() {
  const g = wahl("gruppe"), mass = wahl("mass"), s = STUFEN[g][mass];
  for (const p of $("landkarte").querySelectorAll("[data-i]")) p.setAttribute("class", `s${stufe(masszahl(daten.kreise[p.dataset.i], g, mass), g, mass) ?? "x"}`);
  $("umriss").setAttribute("d", ort ? [...$("landkarte").querySelectorAll(`[data-i="${ort.k}"]`)].map(p => p.getAttribute("d")).join("") : "");
  $("legende").setAttribute("aria-label", `Legende: ${TITEL[mass](g)}`);
  $("legende").replaceChildren(...[0, 1, 2, 3, 4].map(i => el("li", LEGENDE[mass](g, i, s), `s${i}`)), el("li", TITEL[mass](g), "was"));
  kartenzeile();
}

/* Abschnitte */
function zeigeOrt(g, k) {
  $("vor-ort").hidden = $("bereiche-teil").hidden = !k;
  if (!k) return;
  const land = daten.kreise.filter(x => x.id.startsWith(k.id.slice(0, 2)));
  const zeilen = [{ name: k.name, d: k[g].d, eigen: true }];
  if (land.length > 1) zeilen.push({ name: LAENDER[k.id.slice(0, 2)], d: mittel(land, g) });
  zeilen.push({ name: "Deutschland", d: daten.de[g].d });
  const nachbarn = [...new Set(karte.filter(x => x.id === k.id).flatMap(x => x.n))].map(id => daten.kreise.findIndex(x => x.id === (id === "06415" ? "06435" : id))).filter(i => i >= 0 && i !== ort.k)
    .filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => daten.kreise[b][g].d - daten.kreise[a][g].d).slice(0, 6);
  const max = Math.max(...zeilen.map(z => jeArzt(z.d)), ...nachbarn.map(i => jeArzt(daten.kreise[i][g].d)));
  $("vergleich-titel").textContent = `Einwohner je ${WORT[g].kurz}`;
  balken("vergleich", zeilen.map(z => ({ ...z, wert: jeArzt(z.d), text: teiler(z.d) })), max);
  $("nachbar-titel").hidden = !nachbarn.length;
  balken("nachbarn", nachbarn.map(i => ({ name: daten.kreise[i].name, wert: jeArzt(daten.kreise[i][g].d), text: teiler(daten.kreise[i][g].d), klick: () => waehleKreis(i) })), max);

  const t = trend(k[g]), rund = t === null ? null : Math.round(t);
  $("verlauf-titel").textContent = rund === null ? "So hat es sich entwickelt" : Math.abs(rund) < 3 ? "Seit 2015 kaum verändert" : `Seit 2015 ${Math.abs(rund)} % ${rund < 0 ? "weniger" : "mehr"} ${WORT[g].viele} je Einwohner`;
  $("verlauf-text").textContent = `Einwohner je ${WORT[g].kurz}. Steigt die Linie, wird es knapper. Grau: Deutschland.`;
  zeichneVerlauf(g, k);
  const anzahl = Math.round(k[g].d * k.ew / 1e5), aeltere = Math.round(anzahl * k[g].u / 100);
  $("koepfe").hidden = zuKlein(k, g);
  $("alter-text").textContent = zuKlein(k, g) ? `Im Kreis ${anzahl === 1 ? "arbeitet nur eine Kinderärztin oder ein Kinderarzt" : `arbeiten nur rund ${anzahl} ${WORT[g].viele}`}. Auch Praxen im Nachbarkreis kommen infrage.` : `${aeltere ? `Rund ${zahl(aeltere)} von ${zahl(anzahl)}` : `Keiner der rund ${anzahl}`} ${WORT[g].viele}${aeltere ? "n" : ""} ${aeltere === 1 || !aeltere ? "ist" : "sind"} über 65. Bundesweit sind es ${zahl(daten.de[g].ue65)} %.`;
  const voll = Math.round(k[g].u / 5);
  $("koepfe").replaceChildren(...Array.from({ length: 20 }, (_, i) => { const s = svg("svg", { viewBox: "0 0 20 28", class: i < voll ? "alt" : "" }); s.append(svg("circle", { cx: 10, cy: 7, r: 5.5 }), svg("path", { d: "M1 27v-3a9 9 0 0 1 18 0v3z" })); return s; }));

  zeigeBereiche(g, k);
}
function zeigeBereiche(g, k) {
  const zeile = ({ name, grad, status, weit }) => {
    const li = el("li"), [art, text] = lage(grad, status);
    li.append(el("strong", `${zahl(grad)} %`), el("span", name, "name"), el("span", text, `lage ${art}`));
    if (weit !== undefined) li.append(el("small", weit < 1 ? "am Ort" : `${zahl(weit)} km entfernt`));
    return li;
  };
  if (g === "ka") {
    $("bereiche-titel").textContent = "Ist hier Platz für neue Ärzte?";
    $("bereiche-text").textContent = k.ka.vg === undefined ? "Für diesen Kreis lässt sich der Planungsbereich der Kinderärzte nicht eindeutig zuordnen." : "100 % heißt: So viele Kinderärzte, wie die Planung vorsieht.";
    $("bereiche").replaceChildren(...(k.ka.vg === undefined ? [] : [zeile({ name: k.name, grad: k.ka.vg, status: k.ka.st })]));
    return;
  }
  const gross = orte.gem.filter(x => x[1] === ort.k).reduce((a, b) => b[4] > a[4] ? b : a);
  const lat = ort.lat ?? gross[2], lon = ort.lon ?? gross[3];
  $("bereiche-titel").textContent = "Ist hier Platz für neue Ärzte?";
  $("bereiche-text").textContent = `So gut sind die Planungsbereiche rund um ${ort.kreis ? gross[0] : ort.name.replace(/^\d{5} /, "")} besetzt. 100 % heißt: so viele Hausärzte, wie die Planung vorsieht.`;
  $("bereiche").replaceChildren(...naechste(bereiche, lat, lon).map(x => zeile({ name: x.b[0], grad: x.b[1], status: x.b[2], weit: x.km })));
}
function zeigeAusblick(g, k) {
  if (k && zuKlein(k, g)) k = null;
  const d = (k ?? daten.de)[g].d, u = k ? k[g].u : daten.de[g].ue65, n = Number($("nachfolge").value), neu = kuenftigeDichte(d, u, n / 10);
  $("regler").hidden = !u;
  $("nachfolge-wert").textContent = n === 0 ? "niemand" : n === 10 ? "alle" : `${n} von 10`;
  $("ausblick-text").textContent = u ? `${k ? imKreis(k.name).replace(/^i/, "I") : "In Deutschland"} sind ${zahl(u)} % der ${WORT[g].viele} über 65. Schieben Sie den Regler und sehen Sie, was ihr Ruhestand bedeutet.` : `Hier ist derzeit kein ${WORT[g].kurz} über 65. Durch Ruhestand ändert sich vorerst wenig.`;
  $("kuenftig").textContent = teiler(neu);
  const mehr = gerundet(jeArzt(neu)) - gerundet(jeArzt(d));
  const min = daten.kreise.reduce((a, b) => b[g].d < a[g].d ? b : a), nah = daten.kreise.filter(x => x !== k).reduce((a, b) => Math.abs(b[g].d - neu) < Math.abs(a[g].d - neu) ? b : a);
  $("kuenftig-text").textContent = `Einwohner je ${WORT[g].kurz}${mehr > 0 ? `, ${zahl(mehr)} mehr als heute. ` : ", so viele wie heute. "}${mehr <= 0 ? "" : neu < min[g].d ? "So knapp ist es heute in keinem Kreis." : `So knapp ist es heute ${imKreis(nah.name)}.`}`;
  const i = werte.werte;
  $("iges").textContent = g === "ka" ? "" : k && i.igesKreise.wert.includes(k.id)
    ? `Eine Studie des Iges-Instituts zählt diesen Kreis zu den vier am stärksten betroffenen: Die Hausarztdichte könnte hier bis 2040 um ${i.igesRueckgang.wert.join(" bis ")} Prozent sinken.`
    : `Das Iges-Institut erwartet, dass 2040 bundesweit rund ${zahl(i.igesSitze.wert)} Hausarztsitze unbesetzt sind. Heute sind es rund ${zahl(Math.round(daten.de.frei.ha / 100) * 100)}.`;
}
function zeigeRang(g) {
  const mass = wahl("rang");
  $("rangliste").replaceChildren(...rangliste(daten.kreise, g, mass, $("land").value).map(k => {
    const li = el("li", undefined, k === kreis() ? "eigen" : ""), b = el("button");
    b.type = "button"; b.append(el("span", k.name, "name"), el("strong", wertText(k, g, mass)));
    b.addEventListener("click", () => { waehleKreis(daten.kreise.indexOf(k)); $("gebiet").scrollIntoView({ block: "center" }); });
    li.append(b); return li;
  }));
  const land = $("land").value, allein = land && $("rangliste").children.length === 1;
  $("rang-hinweis").hidden = g === "ha" && !allein;
  $("rang-hinweis").textContent = allein ? `${LAENDER[land]} zählt in der Statistik als ein einziger Kreis.` : "Oben stehen oft Landkreise, deren Praxen vor allem in der Stadt nebenan liegen.";
  $("rangliste").setAttribute("aria-label", TITEL[mass](g));
}

function zeige() {
  const g = wahl("gruppe"), k = kreis();
  $("mass-alter").hidden = $("rang-alter").hidden = g === "ka";
  if (g === "ka") for (const n of ["mass", "rang"]) if (wahl(n) === "alter") document.querySelector(`input[name=${n}][value=dichte]`).checked = true;
  document.querySelector("h1").textContent = `Finde ich hier noch einen ${WORT[g].kurz}?`;
  $("gebiet").textContent = k ? (ort.name === k.name ? k.name : `${ort.name}, ${k.name}`) : "Deutschland";
  $("wert").textContent = teiler((k ?? daten.de)[g].d);
  $("erklaerung").textContent = `Einwohner teilen sich ${k ? "hier" : "im Schnitt"} ${WORT[g].eins}.`;
  if (k) {
    const anteil = Math.round(besserVersorgt(daten.kreise, k, g) * 100);
    $("urteil").textContent = anteil > 50 ? `Knapper als in ${Math.min(anteil, 99)} % der Kreise.` : `Besser versorgt als ${Math.min(100 - anteil, 99)} % der Kreise.`;
  } else {
    $("urteil").textContent = `${zahl(Math.round(daten.de.frei[g]))} Sitze sind frei.`;
  }
  faerbe(); zeigeOrt(g, k); zeigeAusblick(g, k); zeigeRang(g);
}

function standort() {
  const status = $("suche-status");
  if (!navigator.geolocation) return void (status.textContent = "Ihr Gerät gibt keinen Standort weiter. Bitte Ort eingeben.");
  status.textContent = "Standort wird gesucht.";
  navigator.geolocation.getCurrentPosition(({ coords: c }) => {
    const [weit, g] = orte.gem.map(x => [km(c.latitude, c.longitude, x[2], x[3]), x]).reduce((a, b) => b[0] < a[0] ? b : a);
    if (weit > 40) return void (status.textContent = "Ihr Standort liegt nicht in Deutschland. Bitte Ort eingeben.");
    uebernimm({ name: g[0], k: g[1], lat: c.latitude, lon: c.longitude });
  }, () => { status.textContent = "Standort nicht verfügbar. Bitte Ort eingeben."; }, { timeout: 10000, maximumAge: 600000 });
}

try {
  [quellen, werte, daten, orte, bereiche, karte] = await Promise.all(["quellen", "werte", "kreise", "orte", "bereiche", "karte"].map(lade));
  index = suchindex(orte, daten.kreise);
  $("quellen").replaceChildren(...quellen.map(q => {
    const li = el("li");
    li.append(Object.assign(el("a", q.name), { href: q.url, rel: "noopener" }), ` Stand ${standText(q.stand)}. Lizenz: `, Object.assign(el("a", q.lizenz.name), { href: q.lizenz.url, rel: "noopener" }), ".");
    return li;
  }));
  $("stand").textContent = standText(daten.stand);
  $("warnung").hidden = !(quellen.some(q => q.rolle === "Hauptdaten" && zuAlt(q)) || ueberfaellig(werte.pruefenBis));
  $("land").append(...Object.entries(LAENDER).sort((a, b) => a[1].localeCompare(b[1], "de")).map(([id, n]) => Object.assign(el("option", n), { value: id })));
  baueKarte();
  const lies = () => { const i = daten.kreise.findIndex(k => `#kreis-${k.id}` === location.hash); ort = i < 0 ? null : { name: daten.kreise[i].name, k: i, kreis: true }; $("ort").value = ort?.name ?? ""; };
  lies(); zeige();
  addEventListener("hashchange", () => { lies(); zeige(); });

  $("form").addEventListener("submit", e => e.preventDefault());
  for (const n of ["gruppe", "mass", "rang"]) document.querySelectorAll(`input[name=${n}]`).forEach(i => i.addEventListener("change", n === "gruppe" ? zeige : n === "mass" ? faerbe : () => zeigeRang(wahl("gruppe"))));
  $("land").addEventListener("change", () => zeigeRang(wahl("gruppe")));
  $("nachfolge").addEventListener("input", () => zeigeAusblick(wahl("gruppe"), kreis()));
  $("standort").addEventListener("click", standort);
  $("ort").addEventListener("input", schlageVor);
  $("ort").addEventListener("focus", () => $("ort").select());
  $("ort").addEventListener("blur", schliesse);
  $("ort").addEventListener("keydown", e => {
    if (e.key === "Escape") return schliesse();
    if (e.key === "Enter") { e.preventDefault(); if (!$("treffer").hidden && treffer.length) uebernimm(treffer[Math.max(aktiv, 0)]); return; }
    if (!["ArrowDown", "ArrowUp"].includes(e.key) || $("treffer").hidden) return;
    e.preventDefault();
    markiere((aktiv + (e.key === "ArrowDown" ? 1 : aktiv < 0 ? 0 : -1) + treffer.length) % treffer.length);
  });
  $("teilen").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); $("teilen-status").textContent = "Link kopiert."; }
    catch { $("teilen-status").textContent = "Bitte den Link aus der Adresszeile kopieren."; }
  });
  let breite = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== breite && kreis()) { breite = innerWidth; zeichneVerlauf(wahl("gruppe"), kreis()); } });
} catch (fehler) {
  console.error(fehler);
  $("erklaerung").textContent = "Die Daten konnten nicht geladen werden. Bitte laden Sie die Seite neu.";
}

// In einem iframe meldet die Seite nur ihre Höhe.
if (parent !== window) new ResizeObserver(() => parent.postMessage({ typ: "hausarzt-check:hoehe", hoehe: document.body.scrollHeight }, "*")).observe(document.body);

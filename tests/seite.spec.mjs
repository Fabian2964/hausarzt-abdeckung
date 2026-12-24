import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const offen = async (page, hash = "") => { await page.goto(`./${hash}`); await expect(page.locator("#wert")).not.toHaveText("–"); };
const axe = page => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();

for (const farbe of ["light", "dark"]) {
  test(`barrierefrei, ${farbe}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: farbe, reducedMotion: "reduce" });
    await offen(page);
    expect((await axe(page)).violations).toEqual([]);
    await page.fill("#ort", "Gütersloh");
    await expect(page.locator("#treffer")).toBeVisible();
    expect((await axe(page)).violations).toEqual([]);
    await page.keyboard.press("Enter");
    await page.locator("summary").click();
    await expect(page.locator("#bereiche li").first()).toBeVisible();
    expect((await axe(page)).violations).toEqual([]);
  });
}
test("Suche mit der Tastatur", async ({ page }) => {
  await offen(page);
  await page.fill("#ort", "59872");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#t0")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page.locator("#gebiet")).toHaveText("59872 Meschede, Hochsauerlandkreis");
  await expect(page.locator("#iges")).toContainText("46 bis 48 Prozent");
  await expect(page).toHaveURL(/#kreis-05958$/);
  await page.fill("#ort", "Berlin");
  await page.keyboard.press("Escape");
  await expect(page.locator("#treffer")).toBeHidden();
});
test("Karte, Hanau zählt zum Main-Kinzig-Kreis", async ({ page }) => {
  await offen(page);
  await page.fill("#ort", "Hanau");
  await page.keyboard.press("Enter");
  await expect(page.locator("#gebiet")).toHaveText("Hanau, Main-Kinzig-Kreis");
  await page.locator('#landkarte [data-i]').first().dispatchEvent("click");
  await expect(page.locator("#gebiet")).not.toHaveText(/Hanau/);
});
test("Kinderarzt blendet Altersmaße aus", async ({ page }) => {
  await offen(page, "#kreis-05754");
  await page.locator("input[name=mass][value=alter]").check({ force: true });
  await page.locator("input[name=gruppe][value=ka]").check({ force: true });
  await expect(page.locator("#mass-alter")).toBeHidden();
  await expect(page.locator("input[name=mass][value=dichte]")).toBeChecked();
  await expect(page.locator("#erklaerung")).toContainText("Kinderärztin");
});
test("Keine Altersangaben bei weniger als zehn Ärzten", async ({ page }) => {
  await offen(page, "#kreis-09472");
  await page.locator("input[name=gruppe][value=ka]").check({ force: true });
  await expect(page.locator("#koepfe")).toBeHidden();
  await expect(page.locator("#alter-text")).not.toContainText("65");
  await expect(page.locator("#ausblick-text")).toContainText("In Deutschland");
});
test("Alle 16 Länder in der Rangliste, auch Hamburg und Berlin", async ({ page }) => {
  await offen(page);
  await expect(page.locator("#land option")).toHaveCount(17);
  for (const land of ["Hamburg", "Berlin"]) {
    await page.locator("#land").selectOption(land);
    await expect(page.locator("#rangliste li")).toHaveCount(1);
    await expect(page.locator("#rangliste")).toContainText(land);
    await expect(page.locator("#rang-hinweis")).toContainText("einziger Kreis");
  }
  await page.locator("#land").selectOption("Bayern");
  await expect(page.locator("#rangliste li")).toHaveCount(10);
  await expect(page.locator("#rang-hinweis")).toBeHidden();
});
test("Regler: alle ersetzt ergibt den heutigen Wert", async ({ page }) => {
  await offen(page, "#kreis-05958");
  await page.locator("#nachfolge").fill("10");
  await expect(page.locator("#kuenftig")).toHaveText(await page.locator("#wert").textContent());
  await page.locator("#nachfolge").fill("0");
  await expect(page.locator("#kuenftig")).not.toHaveText(await page.locator("#wert").textContent());
});
test("320 Pixel ohne Querscrollen, jeder Kreis zeigt Zahlen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await offen(page, "#kreis-07232");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const schlecht = await page.evaluate(async () => {
    const { kreise } = await (await fetch("daten/kreise.json")).json(), liste = [];
    for (const g of ["ha", "ka"]) {
      document.querySelector(`input[name=gruppe][value=${g}]`).click();
      for (const k of kreise) {
        location.hash = `#kreis-${k.id}`; dispatchEvent(new Event("hashchange"));
        if (/NaN|undefined|Infinity|null/.test(document.body.innerText + document.getElementById("verlauf").outerHTML) || document.documentElement.scrollWidth > 320) liste.push(k.name + g);
      }
    }
    return liste;
  });
  expect(schlecht).toEqual([]);
});
test("Keine Verbindung nach außen, Warnung bei alten Daten", async ({ page }) => {
  const fremd = [];
  page.on("request", r => r.url().startsWith("http://127.0.0.1:8124/") || fremd.push(r.url()));
  await offen(page);
  expect(fremd).toEqual([]);
  await expect(page.locator("#warnung")).toBeHidden();
  await page.clock.setFixedTime(new Date("2029-01-01"));
  await offen(page);
  await expect(page.locator("#warnung")).toBeVisible();
});

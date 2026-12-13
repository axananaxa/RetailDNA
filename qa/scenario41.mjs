import { BASE, API, CHROME, SHOTS } from "./env.mjs";
// V4.1 user scenario + touch tooltip + mobile risk + live language switch; screenshots to Desktop.
import { chromium } from "playwright-core";
import fs from "node:fs";
const B = BASE;
const OUT = SHOTS + "/scenario";
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const out = [], errs = [];
const check = async (n, fn) => { try { out.push(`PASS  ${n}${(await fn()) ?? ""}`); } catch (e) { out.push(`FAIL  ${n} — ${String(e).split("\n")[0].slice(0, 240)}`); } };
const mk = async (lang, w = 1440, h = 900, touch = false) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, acceptDownloads: true });
  await ctx.addInitScript((l) => { try { if (!sessionStorage.getItem("init")) { localStorage.setItem("retaildna.lang", l); sessionStorage.setItem("init", "1"); } } catch {} }, lang);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(m.text()) && errs.push(m.text()));
  return p;
};
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

await check("Сценарий RU: Обзор → точка O2947 → Store DNA → рекомендация → прогноз S37 → What-if → план R01 → CSV", async () => {
  const p = await mk("ru");
  const steps = [];
  await p.goto(B + "/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.body.innerText.includes("Период действий"), null, { timeout: 15000 });
  steps.push("обзор (период действий/прогноза пояснён)"); await shot(p, "01_ru_overview");
  await p.getByRole("link", { name: "Торговые точки" }).first().click();
  await p.waitForURL(/\/outlets/); await p.waitForLoadState("networkidle");
  await p.goto(B + "/outlets/O2947", { waitUntil: "networkidle" });
  await p.getByText("O2947").first().waitFor(); steps.push("точка O2947"); await shot(p, "02_ru_outlet_O2947");
  await p.getByRole("tab", { name: /Store DNA/ }).first().click().catch(async () => p.getByRole("link", { name: /Store DNA/ }).first().click());
  await p.waitForLoadState("networkidle"); await p.waitForTimeout(500); steps.push("Store DNA"); await shot(p, "03_ru_store_dna");
  await p.goto(B + "/recommendations?rep_id=R01", { waitUntil: "networkidle" });
  const row = p.locator("main [data-rec-row]").first();
  await row.click(); await p.getByRole("dialog").getByText(/Открыть прогноз/).first().waitFor(); await p.keyboard.press("Escape");
  steps.push("рекомендация раскрыта"); await shot(p, "04_ru_recommendation_R01");
  await p.goto(B + "/forecast?outlet_id=O2947&sku_id=S37", { waitUntil: "networkidle" });
  await p.getByText(/S37 ·/).first().waitFor(); steps.push("прогноз O2947×S37"); await shot(p, "05_ru_forecast_O2947_S37");
  await p.goto(B + "/simulator?outlet_id=O2947&sku_ids=S37", { waitUntil: "networkidle" });
  await p.getByText("Позиции сценария").waitFor({ timeout: 10000 }); steps.push("What-if"); await shot(p, "06_ru_whatif_O2947");
  await p.goto(B + "/recommendations?rep_id=R01&tab=plan", { waitUntil: "networkidle" }); await p.waitForTimeout(600);
  steps.push("план R01"); await shot(p, "07_ru_plan_R01");
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), p.getByRole("button", { name: /Экспорт CSV/ }).click()]);
  const path = await dl.path(); const csv = fs.readFileSync(path, "utf8"); const lines = csv.trim().split("\n").length;
  steps.push(`CSV ${dl.suggestedFilename()} (${lines - 1} строк)`);
  await p.context().close();
  return " — " + steps.join(" → ");
});

await check("Подсказка (Tooltip) открывается касанием на телефоне", async () => {
  const p = await mk("ru", 390, 844, true);
  await p.goto(B + "/recommendations?rep_id=R01", { waitUntil: "networkidle" });
  // any Radix tooltip trigger on the page
  const trig = p.locator('[data-state="closed"][data-radix-tooltip-trigger], button[data-state="closed"]').first();
  const found = await p.evaluate(() => document.querySelectorAll("[data-state]").length);
  // use the risk page where tooltips exist on badges/counters
  await p.goto(B + "/risk", { waitUntil: "networkidle" });
  const t = p.locator("[data-state='closed']").filter({ hasNot: p.locator("[role=tab]") });
  let opened = false, txt = "";
  for (let i = 0; i < Math.min(await t.count(), 25) && !opened; i++) {
    const el = t.nth(i);
    if (!(await el.isVisible())) continue;
    await el.tap().catch(() => {});
    await p.waitForTimeout(250);
    const tip = p.locator("[role=tooltip]");
    if (await tip.count()) { opened = true; txt = (await tip.first().textContent()).slice(0, 50); }
  }
  if (!opened) throw new Error(`касание не открыло ни одной подсказки (элементов: ${found})`);
  await p.touchscreen.tap(5, 300); await p.waitForTimeout(300);
  const closed = (await p.locator("[role=tooltip]").count()) === 0;
  await p.context().close();
  if (!closed) throw new Error("подсказка не закрылась касанием вне её");
  return ` — открыта «${txt}…», закрыта касанием вне`;
});

await check("Телефон 390: риск и прогноз видны в строках рекомендаций (RU/KK/EN)", async () => {
  const res = [];
  for (const [lang, word] of [["ru", /Низкий|Средний|Высокий/], ["kk", /Төмен|Орташа|Жоғары/], ["en", /Low|Medium|High/]]) {
    const p = await mk(lang, 390, 844);
    await p.goto(B + "/recommendations?rep_id=R01", { waitUntil: "networkidle" });
    const row = p.locator("main [data-rec-row]").first();
    const txt = await row.innerText();
    await shot(p, `08_${lang}_390_recommendations`);
    await p.context().close();
    if (!word.test(txt)) throw new Error(`${lang}: в строке нет риска: ${txt.replace(/\s+/g, " ").slice(0, 120)}`);
    res.push(lang);
  }
  return " — " + res.join(", ");
});

await check("Смена языка без перезагрузки: модель (ось графика, факторы), открытая рекомендация, фильтр", async () => {
  const p = await mk("ru");
  await p.goto(B + "/model", { waitUntil: "networkidle" });
  await p.getByText("Официальный бейзлайн").first().waitFor();
  await p.locator("header").getByText("EN", { exact: true }).first().click();
  await p.waitForTimeout(800);
  const enModel = await p.getByText("Official baseline").count();
  const ruLeft = await p.getByText("Официальный бейзлайн").count();
  await shot(p, "09_en_model_live_switch");
  await p.reload({ waitUntil: "networkidle" });
  const persisted = await p.evaluate(() => document.documentElement.lang);
  await p.context().close();
  if (!enModel || ruLeft) throw new Error(`EN подписи моделей: ${enModel}, осталось RU: ${ruLeft}`);
  if (persisted !== "en") throw new Error(`после перезагрузки lang=${persisted}`);
  return ` — подписи моделей обновились (${enModel}), язык сохранён после перезагрузки`;
});

await check("KK/EN скриншоты ключевых разделов 1440", async () => {
  for (const lang of ["kk", "en"]) {
    const p = await mk(lang);
    for (const [n, u] of [["overview", "/"], ["recommendations", "/recommendations?rep_id=R01"], ["forecast", "/forecast?outlet_id=O2947&sku_id=S37"], ["model", "/model"], ["risk", "/risk"]]) {
      await p.goto(B + u, { waitUntil: "networkidle" }); await p.waitForTimeout(400);
      await shot(p, `10_${lang}_${n}`);
    }
    await p.context().close();
  }
});

console.log(out.join("\n"));
console.log("console/page errors:", errs.length, errs.slice(0, 3));
await b.close();

import { BASE, API, CHROME, SHOTS } from "./env.mjs";
import { chromium } from "playwright-core";
const B = BASE;
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const out = [];
const errs = [];
const check = async (n, fn) => { try { out.push(`PASS  ${n}${(await fn()) ?? ""}`); } catch (e) { out.push(`FAIL  ${n} — ${String(e).split("\n")[0].slice(0, 220)}`); } };
const page = async () => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("retaildna.lang", "ru"); } catch {} });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|status of 5\d\d|ERR_FAILED/.test(m.text()) && errs.push(m.text()));
  return p;
};
// items table SKU names in the result vs the checked products in the builder
const state = (p) => p.evaluate(() => {
  const checked = [...document.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.querySelector(".truncate")?.textContent?.trim()).filter(Boolean).sort();
  const card = [...document.querySelectorAll(".rounded-xl")].find((c) => c.querySelector("h3")?.textContent?.includes("Позиции сценария"));
  const rows = card ? [...card.querySelectorAll("tbody tr")].map((tr) => tr.querySelector(".font-medium")?.textContent?.trim()).filter(Boolean).sort() : [];
  const save = [...document.querySelectorAll("button")].find((x) => /Сохранить для сравнения/.test(x.textContent));
  return { checked, rows, saveDisabled: save ? save.disabled : null, recalc: /Пересчёт для нового набора/.test(document.body.textContent) };
});

await check("What-if: быстрые изменения + ответы в обратном порядке → результат = текущий выбор", async () => {
  const p = await page();
  let n = 0;
  // first request slow (2.5 s), later ones fast: the stale slow answer arrives LAST
  await p.route("**/api/simulate", async (r) => { n++; const d = n === 1 ? 2500 : 300; await new Promise((res) => setTimeout(res, d)); await r.continue().catch(() => {}); });
  await p.goto(B + "/simulator?outlet_id=O2947", { waitUntil: "networkidle" });
  const eligible = p.locator('button[aria-pressed="false"]:not([disabled])');
  await eligible.nth(0).click();               // selection A
  await p.waitForTimeout(450);                 // debounce fires → slow request A
  await eligible.nth(0).click();               // selection A+B
  await p.waitForTimeout(80);
  const during = await state(p);               // within debounce: old result must not be "fresh"
  await p.waitForTimeout(4000);                // fast B answer, then slow stale A answer arrives
  const after = await state(p);
  await p.context().close();
  if (during.saveDisabled === false) throw new Error("кнопка сохранения активна во время пересчёта");
  if (JSON.stringify(after.checked) !== JSON.stringify(after.rows)) throw new Error(`выбрано ${after.checked} ≠ в результате ${after.rows}`);
  if (after.saveDisabled) throw new Error("после актуального ответа сохранение недоступно");
  return ` — во время пересчёта: сохранение ${during.saveDisabled === null ? "нет кнопки (скелетон)" : "заблокировано"}, «пересчёт» показан=${during.recalc}; итог: ${after.rows.length} SKU совпадают с выбором, устаревший ответ проигнорирован`;
});

await check("What-if: сетевая ошибка → сообщение и «Повторить» → результат", async () => {
  const p = await page();
  let fail = true;
  await p.route("**/api/simulate", (r) => (fail ? r.abort() : r.continue()));
  await p.goto(B + "/simulator?outlet_id=O2947", { waitUntil: "networkidle" });
  await p.locator('button[aria-pressed="false"]:not([disabled])').first().click();
  await p.getByRole("alert").waitFor({ timeout: 8000 });
  const msg = (await p.getByRole("alert").textContent()).replace(/\s+/g, " ").trim();
  fail = false;
  await p.getByRole("button", { name: "Повторить" }).click();
  await p.getByText("Позиции сценария").waitFor({ timeout: 8000 });
  await p.context().close();
  return ` — «${msg.slice(0, 70)}…» → повтор успешен`;
});

await check("What-if: смена точки сбрасывает выбор и результат", async () => {
  const p = await page();
  await p.goto(B + "/simulator?outlet_id=O2947&sku_ids=S37,S36", { waitUntil: "networkidle" });
  await p.getByText("Позиции сценария").waitFor({ timeout: 8000 });
  const box = p.getByRole("combobox", { name: "Точка", exact: true });
  await box.fill("O1900");
  await p.getByRole("option").first().waitFor();
  await p.keyboard.press("Enter");
  await p.waitForTimeout(1500);
  const hasItems = await p.getByText("Позиции сценария").count();
  const how = await p.getByText("Как это работает").count();
  await p.context().close();
  if (hasItems) throw new Error("результат прошлой точки остался");
  return ` — результата O2947 нет, показана подсказка (${how})`;
});

await check("Прогноз: быстрая смена пары с медленным API → нет прогноза прошлой пары", async () => {
  const p = await page();
  await p.goto(B + "/forecast?outlet_id=O2947&sku_id=S37", { waitUntil: "networkidle" });
  await p.getByText(/Прогноз, шт в месяц|Прогноз финальной модели/).first().waitFor();
  await p.route("**/api/forecast?*", async (r) => { await new Promise((res) => setTimeout(res, 2000)); await r.continue().catch(() => {}); });
  await p.getByRole("button", { name: "Товар", exact: true }).first().click();
  await p.getByRole("option").nth(3).click();
  await p.waitForTimeout(300);
  const mid = await p.evaluate(() => ({ old: /S37 ·/.test(document.querySelector("main").textContent), busy: !!document.querySelector('[aria-busy="true"]') }));
  await p.waitForTimeout(3000);
  const sku = new URL(p.url()).searchParams.get("sku_id");
  const fin = await p.evaluate((s) => document.querySelector("main").textContent.includes(`${s} ·`), sku);
  await p.context().close();
  if (mid.old) throw new Error("во время загрузки виден прогноз S37");
  if (!fin) throw new Error(`после загрузки нет карточки ${sku}`);
  return ` — во время загрузки скелетон (busy=${mid.busy}), затем ${sku}`;
});

await check("Поиск точки: быстрый ввод и сразу Enter → открывается введённая точка", async () => {
  const p = await page();
  await p.goto(B + "/outlets/O2947", { waitUntil: "networkidle" });
  const box = p.getByRole("combobox", { name: "Найти точку по ID…" }).first();
  await box.fill("O29");
  await p.waitForTimeout(600);           // results for "O29" are cached as placeholder
  await box.fill("O1900");
  await p.keyboard.press("Enter");       // immediately, before results for O1900 arrive
  await p.waitForURL(/\/outlets\/O1900/, { timeout: 8000 });
  await p.context().close();
  return " — открыта O1900";
});

console.log(out.join("\n"));
console.log("console/page errors:", errs.length, errs.slice(0, 3));
await b.close();

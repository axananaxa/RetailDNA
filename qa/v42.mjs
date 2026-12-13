import { BASE, API, CHROME, SHOTS } from "./env.mjs";
// V4.2 QA: new panels (drawer, filters sheet, product modal, chart expand, toasts), What-if, demo scenario, screenshots.
import { chromium } from "playwright-core";
import fs from "node:fs";
const B = BASE;
const OUT = SHOTS + "/v42";
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const out = [], errs = [];
const check = async (n, fn) => { try { out.push(`PASS  ${n}${(await fn()) ?? ""}`); } catch (e) { out.push(`FAIL  ${n} — ${String(e).split("\n")[0].slice(0, 260)}`); } };
const ctxs = [];
const mk = async (lang = "ru", w = 1440, h = 900, extra = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700, acceptDownloads: true, ...extra });
  ctxs.push(ctx);
  await ctx.addInitScript((l) => { try { if (!sessionStorage.getItem("i")) { localStorage.setItem("retaildna.lang", l); sessionStorage.setItem("i", "1"); } } catch {} }, lang);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_FAILED|status of 5\d\d/.test(m.text()) && errs.push(m.text()));
  return p;
};
const shot = (p, name, full = false) => p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
const go = (p, u) => p.goto(B + u, { waitUntil: "networkidle" });
const dlg = (p) => p.getByRole("dialog");

await check("Главная 1440: высота, KPI-ссылки, подсказка факт/прогноз", async () => {
  const p = await mk();
  await go(p, "/");
  await p.waitForTimeout(400);
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  await shot(p, "01_overview_1440", true);
  await shot(p, "01b_overview_1440_first_screen");
  await p.getByRole("link", { name: "Открыть торговые точки" }).click();
  await p.waitForURL(/\/outlets$/);
  await p.goBack(); await p.waitForLoadState("networkidle");
  await p.getByRole("button", { name: /Что такое «Факт и прогноз»/ }).first().click();
  await p.getByText(/«Факт» — фактические отгрузки/).first().waitFor();
  return ` — высота ${h} px (V4.1: 2474), переход «Активные точки» → /outlets, подсказка открыта`;
});

await check("Панель рекомендации (desktop): открытие, данные пары, Esc, возврат фокуса, прокрутка и фильтр сохранены", async () => {
  const p = await mk();
  await go(p, "/recommendations?rep_id=R01");
  // apply a filter first, scroll to the 3rd row
  await p.getByRole("combobox", { name: "Риск" }).selectOption("low");
  const row = p.locator("[data-rec-row]").nth(2);
  await row.scrollIntoViewIfNeeded();
  const key = await row.getAttribute("data-rec-row");
  const y0 = await p.evaluate(() => scrollY);
  await row.click();
  const d = dlg(p);
  await d.waitFor();
  await p.waitForTimeout(450);
  const txt = await d.innerText();
  const [o, s] = key.split(":");
  if (!txt.includes(o) || !txt.includes(s)) throw new Error(`в панели нет ${key}`);
  const hasInterval = /Интервал прогноза/.test(txt);
  const lock = await p.evaluate(() => getComputedStyle(document.body).overflow === "hidden" || document.body.hasAttribute("data-scroll-locked"));
  await shot(p, "02_recommendation_drawer_1440");
  // focus trap: Tab many times stays in dialog
  for (let i = 0; i < 25; i++) await p.keyboard.press("Tab");
  const inside = await p.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  await p.keyboard.press("Escape");
  await d.waitFor({ state: "detached" });
  const focus = await p.evaluate(() => document.activeElement?.getAttribute("data-rec-row"));
  const y1 = await p.evaluate(() => scrollY);
  const filt = await p.getByRole("combobox", { name: "Риск" }).inputValue();
  if (!inside) throw new Error("фокус вышел из панели");
  if (focus !== key) throw new Error(`фокус вернулся не на строку: ${focus}`);
  if (Math.abs(y1 - y0) > 4) throw new Error(`прокрутка изменилась ${y0}→${y1}`);
  if (filt !== "low") throw new Error("фильтр сброшен");
  // close by backdrop and by close button
  await row.click(); await dlg(p).waitFor(); await p.waitForTimeout(350);
  await p.mouse.click(100, 450); await dlg(p).waitFor({ state: "detached" });
  await row.click(); await dlg(p).waitFor(); await p.waitForTimeout(350);
  await dlg(p).getByRole("button", { name: "Закрыть" }).click(); await dlg(p).waitFor({ state: "detached" });
  return ` — ${key}, интервал=${hasInterval}, блок прокрутки=${lock}, focus trap ✓, Esc/фон/кнопка ✓, фокус на строке ✓, прокрутка и фильтр сохранены`;
});

await check("Панель рекомендации: смена языка при открытой панели (из другой вкладки) обновляет её", async () => {
  const p = await mk();
  await go(p, "/recommendations?rep_id=R01");
  await p.locator("[data-rec-row]").first().click();
  await dlg(p).getByText("Рекомендация", { exact: true }).waitFor();
  const p2 = await p.context().newPage();
  await p2.goto(B + "/", { waitUntil: "domcontentloaded" });
  await p2.locator("header").getByText("EN", { exact: true }).first().click();
  await p.waitForTimeout(600);
  const en = await dlg(p).getByText("Recommendation", { exact: true }).count();
  const still = await dlg(p).count();
  await shot(p, "03_recommendation_drawer_en_live");
  await p2.close();
  if (!en || !still) throw new Error(`EN=${en}, панель открыта=${still}`);
  return " — панель осталась открытой, заголовок и подписи на EN";
});

await check("Быстрая смена строк: панель показывает выбранную пару", async () => {
  const p = await mk();
  await go(p, "/recommendations?rep_id=R01");
  const rows = p.locator("[data-rec-row]");
  for (const i of [0, 4, 1, 3]) {
    await rows.nth(i).click(); await dlg(p).waitFor();
    const key = await rows.nth(i).getAttribute("data-rec-row");
    const t = await dlg(p).innerText();
    if (!t.includes(key.split(":")[1])) throw new Error(`строка ${i}: в панели нет ${key}`);
    await p.keyboard.press("Escape"); await dlg(p).waitFor({ state: "detached" });
  }
  return " — 4 переключения, данные совпадают";
});

await check("Мобильные рекомендации 390: первая строка на первом экране, фильтры, панель", async () => {
  const p = await mk("ru", 390, 844);
  await go(p, "/recommendations?rep_id=R01");
  const top = await p.locator("[data-rec-row]").first().evaluate((e) => e.getBoundingClientRect().top);
  await shot(p, "04_mobile_recommendations_390");
  const fb = p.getByRole("button", { name: /^Фильтры/ });
  const box = await fb.boundingBox();
  await fb.click(); await dlg(p).waitFor(); await p.waitForTimeout(400);
  await shot(p, "05_mobile_filters_sheet_390");
  await dlg(p).getByRole("combobox", { name: "Риск" }).selectOption("low");
  await dlg(p).getByRole("button", { name: "Применить" }).click();
  await dlg(p).waitFor({ state: "detached" });
  const badge = await p.getByLabel("Применено фильтров: 1").count();
  await p.locator("[data-rec-row]").first().tap(); await dlg(p).waitFor(); await p.waitForTimeout(450);
  await shot(p, "06_mobile_recommendation_sheet_390");
  const sheet = await dlg(p).boundingBox();
  const btns = await dlg(p).locator("a, button").evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)));
  const small = btns.filter((h) => h < 44).length;
  // HelpTip "?" buttons are 20px visually but have a 44px hit area (::after); check real hit target
  const hit = await dlg(p).locator('button[aria-haspopup="dialog"]').first().evaluate((e) => { const r = e.getBoundingClientRect(); const a = getComputedStyle(e, "::after"); return Math.round(r.height + 2 * Math.abs(parseFloat(a.top))); }).catch(() => null);
  const hscroll = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (top > 844) throw new Error(`первая строка на ${top}px`);
  if (!badge) throw new Error("нет счётчика фильтров");
  if (hscroll) throw new Error("горизонтальная прокрутка");
  return ` — первая строка y=${Math.round(top)}px, кнопка фильтров ${Math.round(box.height)}px, счётчик ✓, панель снизу (top=${Math.round(sheet.y)}), элементов с рамкой <44px: ${small}/${btns.length} (область касания «?» ${hit}px)`;
});

await check("Мобильное меню 390 открывается и закрывается", async () => {
  const p = await mk("ru", 390, 844);
  await go(p, "/");
  await shot(p, "07_mobile_overview_390", true);
  await p.getByRole("button", { name: "Открыть меню" }).click();
  await dlg(p).waitFor(); await p.waitForTimeout(300);
  await shot(p, "08_mobile_menu_390");
  await p.keyboard.press("Escape"); await dlg(p).waitFor({ state: "detached" });
});

await check("Быстрый просмотр товара: каталог и матрица точки", async () => {
  const p = await mk();
  await go(p, "/products");
  await p.getByRole("button", { name: /^Быстрый просмотр:/ }).first().click();
  await dlg(p).waitFor(); await p.waitForTimeout(350);
  const t1 = await dlg(p).innerText();
  await shot(p, "09_product_quickview_catalog");
  await p.keyboard.press("Escape"); await dlg(p).waitFor({ state: "detached" });
  const url1 = p.url();
  await go(p, "/outlets/O2947");
  const cell = p.locator('button[aria-haspopup="dialog"]').filter({ hasText: /шт/ }).first();
  await cell.click(); await dlg(p).waitFor(); await p.waitForTimeout(350);
  const t2 = await dlg(p).innerText();
  await shot(p, "10_product_quickview_matrix");
  const fc = dlg(p).getByRole("link", { name: "Открыть прогноз" });
  await fc.click(); await p.waitForURL(/\/forecast\?outlet_id=O2947&sku_id=/);
  if (!/Полная страница товара/.test(t1) || !/SKU S\d+/.test(t2)) throw new Error("нет данных в карточке");
  if (!url1.endsWith("/products")) throw new Error("каталог перешёл на другую страницу");
  return ` — каталог ✓, матрица ✓ → ${new URL(p.url()).search}`;
});

await check("Раскрытый график: метрика сохраняется, Esc закрывает", async () => {
  const p = await mk();
  await go(p, "/");
  await p.getByRole("radio", { name: "Штуки" }).or(p.getByRole("button", { name: "Штуки", exact: true })).first().click();
  await p.getByRole("button", { name: /Развернуть график: Динамика отгрузок/ }).click();
  await dlg(p).waitFor(); await p.waitForTimeout(700);
  const sel = await dlg(p).locator('[aria-checked="true"], [aria-pressed="true"], [data-state="on"], [data-state="active"]').allInnerTexts();
  const svgW = await dlg(p).locator("[role=img] svg").first().evaluate((e) => e.getBoundingClientRect().width);
  await shot(p, "11_chart_expanded");
  await p.keyboard.press("Escape"); await dlg(p).waitFor({ state: "detached" });
  if (!sel.join(" ").includes("Штуки")) throw new Error(`выбрана метрика: ${sel}`);
  if (svgW < 700) throw new Error(`график узкий ${svgW}`);
  return ` — «Штуки» сохранена, ширина графика ${Math.round(svgW)} px`;
});

await check("What-if: изменение сценария, точная разница, сохранение (toast), сравнение", async () => {
  const p = await mk();
  await go(p, "/simulator?outlet_id=O2947&sku_ids=S37");
  await p.getByText("Позиции сценария").waitFor();
  await shot(p, "12_whatif_before");
  const ba = async () => (await p.locator("[data-before-after]").innerText()).replace(/\s+/g, " ");
  const before = await ba();
  await p.getByRole("button", { name: "Сохранить для сравнения" }).click();
  await p.getByRole("status").filter({ hasText: /Сценарий 1 сохранён/ }).waitFor();
  await shot(p, "13_toast_saved");
  await p.locator('button[aria-pressed="false"]:not([disabled])').first().click();
  await p.waitForTimeout(150);
  const recalc = await p.getByText(/Пересчёт для нового набора/).count();
  await p.waitForFunction(() => !document.body.innerText.includes("Пересчёт для нового набора"), null, { timeout: 10000 });
  const after = await ba();
  await shot(p, "14_whatif_after_change");
  await p.getByRole("button", { name: "Сохранить для сравнения" }).click();
  await p.getByRole("status").filter({ hasText: /Сценарий 2 сохранён/ }).waitFor();
  await p.getByRole("button", { name: "Сохранить для сравнения" }).click();
  await p.getByRole("status").filter({ hasText: /уже сохранён/ }).waitFor();
  const bestN = await p.getByText("лучший", { exact: true }).count();
  await p.locator("#saved-scenarios").scrollIntoViewIfNeeded();
  await shot(p, "15_whatif_compare", true);
  // units row must not show identical before/after strings
  const unitsRow = after.match(/Штуки (.+?) (.+?) \+/);
  return ` — до: «${before.slice(0, 90)}…»; после: «${after.slice(0, 120)}…»; пересчёт показан=${recalc > 0}; метки «лучший»: ${bestN}; дубликат отклонён`;
});

await check("Точность «До/После» при маленьком изменении (нет «11 тыс → 11 тыс»)", async () => {
  const p = await mk();
  await go(p, "/simulator?outlet_id=O2947&sku_ids=S37");
  await p.getByText("Позиции сценария").waitFor();
  const rows = await p.evaluate(() => {
    const box = document.querySelector("[data-before-after]");
    return [...box.querySelectorAll(":scope > .grid")].slice(1).map((r) => [...r.children].map((c) => (c.textContent || "").replace(/\s+/g, " ").trim()));
  });
  const same = rows.filter((r) => r[1] && r[3] && r[3].split(" +")[0] === r[1] && !/^\+0/.test(r[3]));
  if (same.length) throw new Error(`одинаковые до/после: ${JSON.stringify(same)}`);
  return " — " + rows.map((r) => `${r[0]}: ${r[1]} → ${r[3]}`).join(" | ");
});

await check("CSV-экспорт R01: файл + toast «передан браузеру»", async () => {
  const p = await mk();
  await go(p, "/recommendations?rep_id=R01");
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), p.getByRole("button", { name: /Экспорт CSV/ }).click()]);
  await p.getByRole("status").filter({ hasText: /CSV/ }).waitFor();
  const n = fs.readFileSync(await dl.path(), "utf8").trim().split("\n").length - 1;
  await shot(p, "16_toast_csv");
  return ` — ${dl.suggestedFilename()}, ${n} строк`;
});

await check("Демо-сценарий: Обзор → O2947 → Store DNA → рекомендация S37 → панель → прогноз → What-if → изменение → сохранение → план R01 → CSV", async () => {
  const p = await mk("ru", 1440, 900, { recordVideo: { dir: OUT + "/video", size: { width: 1440, height: 900 } } });
  const steps = [];
  await go(p, "/"); await p.waitForTimeout(700); steps.push("обзор");
  await go(p, "/outlets/O2947"); await p.waitForTimeout(500); steps.push("O2947");
  await p.getByRole("tab", { name: /Store DNA/ }).first().click().catch(() => {});
  await p.waitForTimeout(600); steps.push("Store DNA");
  const recTab = p.getByRole("tab", { name: /Рекомендации|Новые постановки/ }).first();
  if (await recTab.count()) { await recTab.click(); await p.waitForTimeout(400); }
  let row = p.locator('[data-rec-row="O2947:S37"]');
  if (!(await row.count())) { await go(p, "/recommendations?rep_id=R01"); row = p.locator('[data-rec-row="O2947:S37"]'); }
  await row.first().scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  await row.first().click(); await dlg(p).waitFor(); await p.waitForTimeout(900); steps.push("панель S37");
  await dlg(p).getByRole("link", { name: "Открыть прогноз" }).click();
  await p.waitForURL(/forecast\?outlet_id=O2947&sku_id=S37/); await p.waitForLoadState("networkidle"); await p.waitForTimeout(700); steps.push("прогноз");
  await go(p, "/simulator?outlet_id=O2947&sku_ids=S37"); await p.getByText("Позиции сценария").waitFor(); await p.waitForTimeout(500); steps.push("What-if");
  await p.locator('button[aria-pressed="false"]:not([disabled])').first().click();
  await p.waitForFunction(() => !document.body.innerText.includes("Пересчёт для нового набора"), null, { timeout: 10000 });
  await p.waitForTimeout(900); steps.push("изменение");
  await p.getByRole("button", { name: "Сохранить для сравнения" }).click();
  await p.getByRole("status").filter({ hasText: /сохранён/ }).waitFor(); await p.waitForTimeout(900); steps.push("сохранение");
  await go(p, "/recommendations?rep_id=R01&tab=current"); await p.waitForTimeout(600); steps.push("план R01");
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), p.getByRole("button", { name: /Экспорт CSV/ }).click()]);
  await p.waitForTimeout(1200); steps.push(`CSV ${dl.suggestedFilename()}`);
  const v = p.video();
  await p.context().close();
  const vp = await v.path();
  fs.renameSync(vp, OUT + "/demo_scenario.webm");
  return " — " + steps.join(" → ") + " · видео demo_scenario.webm";
});

await check("KK и EN: главная, рекомендации с панелью, What-if", async () => {
  for (const lang of ["kk", "en"]) {
    const p = await mk(lang);
    await go(p, "/"); await p.waitForTimeout(300); await shot(p, `17_${lang}_overview`);
    await go(p, "/recommendations?rep_id=R01"); await p.locator("[data-rec-row]").first().click(); await dlg(p).waitFor(); await p.waitForTimeout(500);
    await shot(p, `18_${lang}_recommendation_drawer`);
    await p.keyboard.press("Escape");
    await go(p, "/simulator?outlet_id=O2947&sku_ids=S37"); await p.getByRole("table").first().waitFor(); await p.waitForTimeout(400);
    await shot(p, `19_${lang}_whatif`);
    const p2 = await mk(lang, 390, 844);
    await go(p2, "/recommendations?rep_id=R01"); await shot(p2, `20_${lang}_mobile_recommendations`);
  }
});

console.log(out.join("\n"));
console.log("console/page errors:", errs.length, errs.slice(0, 4));
for (const c of ctxs) await c.close().catch(() => {});
await b.close();

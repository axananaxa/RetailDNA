import { BASE, API, CHROME, SHOTS } from "./env.mjs";
import { chromium } from "playwright-core";
const B = BASE;
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
const watch = (p) => {
  p.on("pageerror", (e) => errors.push(`${p.url()}: ${e}`));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_FAILED|status of 500/.test(m.text()) && errors.push(`${p.url()}: ${m.text()}`));
};
watch(page);
const results = [];
const check = async (name, fn) => {
  try {
    const r = await fn();
    results.push(`PASS  ${name}${r ? ` — ${r}` : ""}`);
  } catch (e) {
    results.push(`FAIL  ${name} — ${String(e).split("\n")[0].slice(0, 220)}`);
  }
};
const settle = (ms = 800) => page.waitForTimeout(ms);
const j = async (path) => (await fetch(API + path)).json();

/* ---------- Navigation: all 10 sections ---------- */
await check("Все 10 разделов открываются через меню", async () => {
  await page.goto(`${B}/`, { waitUntil: "networkidle" });
  const names = ["Торговые точки", "Store DNA", "Товары", "Лаборатория прогноза", "Центр рекомендаций", "What-if симулятор", "Управление рисками", "Интеллект модели", "Супервайзеры", "Обзор"];
  for (const n of names) {
    await page.locator("aside").getByRole("link", { name: n, exact: true }).click();
    await page.waitForLoadState("networkidle");
    await page.locator("h1").first().waitFor();
  }
  return `${names.length} переходов`;
});

/* ---------- Overview action plan ---------- */
await check("Обзор: «План действий» — значения = API, плитки ведут в разделы", async () => {
  const k = (await j("/api/overview")).kpis;
  await page.goto(`${B}/`, { waitUntil: "networkidle" });
  await settle(1200);
  const plan = page.locator(".rounded-xl", { hasText: "План действий" }).first();
  const txt = (await plan.textContent()).replace(/\s/g, "");
  for (const v of [k.rec_new_count, k.dns_count, k.verify_count]) {
    const f = new Intl.NumberFormat("ru-RU").format(v).replace(/\s/g, "");
    if (!txt.includes(f)) throw new Error(`нет значения ${v} в блоке`);
  }
  await plan.getByRole("link", { name: /Проверить остатки/ }).click();
  await page.waitForURL(/\/risk\?kind=verify/);
  await page.goto(`${B}/`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Перейти к рекомендациям" }).click();
  await page.waitForURL(/\/recommendations/);
  return `${k.rec_new_count} / ${k.dns_count} / ${k.verify_count}`;
});

/* ---------- Outlets: filters, sort, pagination ---------- */
await check("Торговые точки: фильтр, сортировка, пагинация, переход в профиль", async () => {
  await page.goto(`${B}/outlets`, { waitUntil: "networkidle" });
  await page.getByLabel("Тип", { exact: true }).selectOption({ index: 1 });
  await page.waitForURL(/type=/);
  await page.getByRole("button", { name: "Сбросить фильтры" }).first().click();
  await page.getByRole("button", { name: /^SKU/ }).click();
  await page.waitForURL(/sort=n_skus/);
  await page.getByRole("button", { name: "Вперёд" }).click();
  await page.waitForURL(/page=2/);
  await page.locator("tbody tr").first().click();
  await page.waitForURL(/\/outlets\/O\d+/);
});

/* ---------- Store DNA tabs ---------- */
await check("Store DNA: сводка + вкладки (прямая ссылка ?tab=recs)", async () => {
  await page.goto(`${B}/outlets/O2947?tab=recs`, { waitUntil: "networkidle" });
  const sel = await page.getByRole("tab", { selected: true }).textContent();
  if (!/Рекомендации/.test(sel)) throw new Error(`выбрана вкладка «${sel}»`);
  await page.getByRole("tab", { name: /Товарная матрица/ }).click();
  await page.locator('button[aria-label*="шт/мес"]').first().waitFor();
  const cells = await page.locator('button[aria-label*="шт/мес"]').count();
  if (cells < 30) throw new Error(`ячеек матрицы ${cells}`);
  return `${cells} ячеек матрицы`;
});

/* ---------- Products ---------- */
await check("Товары: фильтр групп + вкладки + «Показать ещё»", async () => {
  await page.goto(`${B}/products`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Снеки" }).click();
  await page.getByText(/^\s*7 из 40/).waitFor();
  await page.goto(`${B}/products/S37?tab=top`, { waitUntil: "networkidle" });
  const before = await page.locator('[role="tabpanel"] [data-rec-row]').count();
  const more = page.getByRole("button", { name: /Показать ещё/ });
  if (await more.count()) await more.click();
  const after = await page.locator('[role="tabpanel"] [data-rec-row]').count();
  return `строк ${before} → ${after}`;
});

/* ---------- Forecast Lab ---------- */
await check("Прогноз: одно среднее значение, нет прогнозных месяцев на графике", async () => {
  await page.goto(`${B}/forecast?outlet_id=O2947&sku_id=S37`, { waitUntil: "networkidle" });
  await settle(1200);
  const f = await j("/api/forecast?outlet_id=O2947&sku_id=S37");
  const chartText = await page.locator('div[role="img"][aria-label="История отгрузок группы товара в точке"]').textContent();
  if (/янв 27|фев 27/.test(chartText)) throw new Error("на графике есть прогнозные месяцы");
  await page.getByText(/Среднее за январь–февраль 2027/).first().waitFor();
  await page.getByText(/одно среднемесячное значение/).first().waitFor();
  const formula = await page.getByText(/округлено до тенге/).textContent();
  const units = formula.match(/×\s*([\d\s ,]+)\s*шт/)[1].replace(/[\s ]/g, "").replace(",", ".");
  if (Number(units) !== f.prediction.units) throw new Error(`в формуле ${units}, в API ${f.prediction.units}`);
  return `${formula.trim()} | API amount ${f.prediction.amount_kzt}`;
});
await check("Прогноз: проверочная пара помечена, показан OOF из отчёта модели", async () => {
  await page.goto(`${B}/forecast?outlet_id=O1900&sku_id=S35`, { waitUntil: "networkidle" });
  await page.getByText("Прогноз финальной модели, шт в месяц").waitFor();
  const t = await page.getByText(/Честный прогноз этой пары вне выборки/).textContent();
  const rep = await (await fetch(API + "/api/model")).json();
  const le = rep.largest_errors.find((x) => x.outlet_id === "O1900" && x.sku_id === "S35");
  const want = le.pred.toFixed(2).replace(".", ",");
  if (!t.includes(want)) throw new Error(`ожидали OOF ${want} из API: ${t}`);
  return `OOF ${want} (из /api/model) / факт ${le.actual}`;
});
await check("Прогноз: выбор точки и товара через формы", async () => {
  await page.goto(`${B}/forecast`, { waitUntil: "networkidle" });
  await page.getByRole("combobox", { name: "Точка" }).fill("O1900");
  await page.getByRole("option").first().waitFor();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Товар" }).click();
  await page.getByRole("option").first().click();
  await page.getByText("История отгрузок группы товара в точке").waitFor({ timeout: 10000 });
});

/* ---------- Recommendations ---------- */
await check("Рекомендации: вкладки, «Почему», переходы, лимит 15", async () => {
  await page.goto(`${B}/recommendations?rep_id=R01`, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: /Сюда не продавать/ }).click();
  await page.waitForURL(/tab=dns/);
  await page.getByRole("tab", { name: /Новые постановки/ }).click();
  await page.locator('[role="tabpanel"] [data-rec-row]').first().click();
  await page.getByText("Почему рекомендуем — кратко").waitFor();
  await page.getByRole("dialog").getByText("Рекомендация", { exact: true }).waitFor();
  const rows = await page.locator('[role="tabpanel"] [data-rec-row]').count();
  if (rows > 15) throw new Error(`новых строк ${rows} > 15`);
  await page.getByRole("dialog").getByRole("link", { name: "Перейти в What-if" }).click();
  await page.waitForURL(/\/simulator\?outlet_id=.*sku_ids=/);
  return `${rows} новых строк`;
});
await check("Рекомендации: CSV-экспорт", async () => {
  await page.goto(`${B}/recommendations?rep_id=R02`, { waitUntil: "networkidle" });
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.getByRole("button", { name: /Экспорт CSV/ }).click()]);
  return dl.suggestedFilename();
});

/* ---------- What-if ---------- */
await check("What-if: лучшие → результат, до/после, таблица на всю ширину, сохранение", async () => {
  await page.goto(`${B}/simulator?outlet_id=O2947`, { waitUntil: "networkidle" });
  await page.getByText("Как это работает").waitFor();
  await page.getByRole("button", { name: /Выбрать лучшие/ }).click();
  await page.getByText("Результат сценария").first().waitFor({ timeout: 15000 });
  await page.getByText("Позиции сценария").waitFor();
  const w = await page.evaluate(() => {
    const th = [...document.querySelectorAll("th")].find((x) => x.textContent.trim() === "Товар");
    return { col: th.getBoundingClientRect().width, table: th.closest(".rounded-xl").getBoundingClientRect().width };
  });
  if (w.col < 200) throw new Error(`колонка «Товар» ${w.col}px`);
  await page.getByRole("button", { name: /Сохранить для сравнения/ }).click();
  await page.getByText("Сравнение сценариев").waitFor();
  return `колонка «Товар» ${Math.round(w.col)}px, карточка ${Math.round(w.table)}px`;
});

/* ---------- Risk: rapid switching with artificial delay ---------- */
await check("Риски: быстрые переключения с задержкой API — нет чужих строк", async () => {
  const first = {};
  for (const k of ["do_not_sell", "verify", "pack_risk", "low_demand"]) {
    const d = await j(`/api/risk?kind=${k}&page=1&page_size=25`);
    first[k] = d.items.items[0].outlet_id;
  }
  const p2 = await ctx.newPage();
  watch(p2);
  await p2.route("**/api/risk?*", async (r) => {
    await new Promise((res) => setTimeout(res, 700 + Math.random() * 900));
    await r.continue().catch(() => {});
  });
  await p2.goto(`${B}/risk`, { waitUntil: "networkidle" });
  const labels = { do_not_sell: "Не продавать", verify: "Проверить остатки", pack_risk: "Риск упаковки", low_demand: "Низкий спрос" };
  const seq = ["verify", "pack_risk", "low_demand", "do_not_sell", "pack_risk", "verify"];
  const violations = [];
  const probe = async (expected) => {
    const st = await p2.evaluate(() => {
      const card = [...document.querySelectorAll(".rounded-xl")].find((c) => c.textContent.includes("Проблемные пары"));
      const tr = card?.querySelector("tbody tr");
      const rec = card?.querySelector("[data-rec-row]");
      const row = (tr || rec)?.textContent ?? null;
      return { row, header: card?.querySelector("p")?.textContent ?? "", skeleton: !!card?.querySelector('[aria-busy="true"]') };
    });
    if (!st.header.includes(labels[expected])) violations.push(`заголовок «${st.header}» ≠ ${expected}`);
    if (st.row) {
      const other = Object.entries(first).filter(([k]) => k !== expected).find(([, id]) => st.row.startsWith(id) || st.row.includes(`${id}`) && !st.row.includes(first[expected]));
      if (!st.row.includes(first[expected]) && other) violations.push(`в «${expected}» строка другой категории (${other[0]})`);
    }
    return st;
  };
  let skeletonsSeen = 0;
  for (const k of seq) {
    await p2.locator("[role=group] button", { hasText: labels[k] }).click();
    await p2.waitForTimeout(120);
    const st = await probe(k);
    if (st.skeleton) skeletonsSeen++;
  }
  const last = seq[seq.length - 1];
  await p2.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 });
  await p2.waitForTimeout(400);
  const fin = await probe(last);
  await p2.close();
  if (!fin.row || !fin.row.includes(first[last])) violations.push(`после загрузки строка «${(fin.row || "").slice(0, 40)}» не из ${last}`);
  if (violations.length) throw new Error(violations.join("; "));
  return `${seq.length} переключений, skeleton показан ${skeletonsSeen} раз, итог = ${last}`;
});

/* ---------- Missing data ---------- */
await check("Нет данных: risk отсутствует у ТП → «Нет данных», а не нули", async () => {
  const p3 = await ctx.newPage();
  watch(p3);
  await p3.route("**/api/supervisors/SV1", async (r) => {
    const res = await r.fetch();
    const d = await res.json();
    d.reps.forEach((x) => delete x.risk);
    delete d.supervisor.risk;
    await r.fulfill({ response: res, json: d });
  });
  await p3.goto(`${B}/supervisors/SV1`, { waitUntil: "networkidle" });
  await p3.waitForTimeout(800);
  const n = await p3.getByText("Нет данных", { exact: true }).count();
  await p3.close();
  if (n < 2) throw new Error(`«Нет данных» найдено ${n}`);
  return `«Нет данных» × ${n}`;
});
await check("Нет данных: similarity отсутствует → «—», а не 0 %", async () => {
  const p4 = await ctx.newPage();
  watch(p4);
  await p4.route("**/api/forecast?*", async (r) => {
    const res = await r.fetch();
    const d = await res.json();
    d.evidence.similar_outlets.forEach((x) => delete x.similarity);
    await r.fulfill({ response: res, json: d });
  });
  await p4.goto(`${B}/forecast?outlet_id=O2947&sku_id=S37`, { waitUntil: "networkidle" });
  await p4.getByText("Похожие точки с этим товаром").waitFor();
  const chips = await p4.locator('a[href^="/outlets/"]', { hasText: "шт" }).allTextContents();
  await p4.close();
  if (chips.some((c) => /0\s?%/.test(c))) throw new Error(chips[0]);
  return chips[0]?.replace(/\s+/g, " ");
});

/* ---------- API connectivity ---------- */
await check("API: статус «недоступен» при сбое /health и ошибка+повтор на странице", async () => {
  const p5 = await ctx.newPage();
  watch(p5);
  let fail = true;
  await p5.route("**/api/health", (r) => r.abort());
  await p5.route("**/api/overview", (r) => (fail ? r.fulfill({ status: 500, json: { detail: "Тестовая ошибка" } }) : r.continue()));
  await p5.goto(`${B}/`, { waitUntil: "domcontentloaded" });
  await p5.getByText("API недоступен").first().waitFor({ timeout: 10000 });
  await p5.getByRole("alert").first().waitFor({ timeout: 20000 });
  fail = false;
  await p5.getByRole("button", { name: "Повторить" }).first().click();
  await p5.getByText("План действий", { exact: false }).first().waitFor({ timeout: 10000 });
  await p5.close();
});

/* ---------- Model metrics from API ---------- */
await check("Модель: метрики на странице = API, вкладки по прямой ссылке", async () => {
  const m = await j("/api/model");
  const sel = m.models.find((x) => x.name === m.selected);
  const base = m.models.find((x) => x.name === "baseline");
  await page.goto(`${B}/model?tab=compare`, { waitUntil: "networkidle" });
  const selTab = await page.getByRole("tab", { selected: true }).first().textContent();
  if (!/Сравнение моделей/.test(selTab)) throw new Error(`выбрана «${selTab}»`);
  const body = (await page.locator("main").textContent()).replace(/\s/g, "");
  const f3 = (v) => new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(v);
  for (const v of [sel.logmae, base.logmae]) if (!body.includes(f3(v))) throw new Error(`нет ${v}`);
  const pct = Math.round((1 - sel.logmae / base.logmae) * 100);
  if (!body.includes(`нижена${pct}`)) throw new Error(`нет «ниже на ${pct} %»`);
  for (const tab of ["Качество модели", "Объяснимость", "Ошибки", "Качество данных", "Дополнительные проверки"]) {
    await page.getByRole("tab", { name: tab }).click();
    await page.waitForTimeout(400);
  }
  const charts = await page.evaluate(() => [...document.querySelectorAll('[role="tabpanel"] div[role="img"]')].map((c) => Math.round(c.getBoundingClientRect().width)));
  if (charts.some((w) => w < 200)) throw new Error(`узкий график после переключения: ${charts}`);
  return `logMAE ${f3(sel.logmae)} / ${f3(base.logmae)}, −${pct} %, ширина графиков ${charts.join(", ")}px`;
});

/* ---------- Supervisors ---------- */
await check("Супервайзеры: сводка однородного риска, «Показать ещё», переход к плану ТП", async () => {
  await page.goto(`${B}/supervisors/SV1`, { waitUntil: "networkidle" });
  await page.getByText(/одинаково у всех/).waitFor();
  const more = page.getByRole("button", { name: /Показать ещё/ });
  const n = await more.count();
  if (n) await more.first().click();
  await page.locator("tbody tr").first().click();
  await page.waitForURL(/recommendations\?rep_id=/);
  return `кнопок «Показать ещё»: ${n}`;
});

/* ---------- Language, drawer ---------- */
await check("Переключатель языка и мобильное меню", async () => {
  await page.goto(`${B}/`, { waitUntil: "networkidle" });
  await page.getByRole("radio", { name: "EN" }).first().click();
  await page.getByRole("link", { name: "Outlets" }).first().waitFor();
  await page.getByRole("radio", { name: "RU" }).first().click();
  const m = await browser.newPage({ viewport: { width: 390, height: 844 } });
  watch(m);
  await m.goto(`${B}/`, { waitUntil: "networkidle" });
  await m.getByRole("button", { name: "Открыть меню" }).click();
  await m.getByRole("dialog").getByRole("link", { name: "Интеллект модели" }).click();
  await m.waitForURL(/\/model/);
  await m.close();
});

console.log(results.join("\n"));
console.log(`\nconsole/page errors: ${errors.length}${errors.length ? "\n" + errors.slice(0, 6).join("\n") : ""}`);
await browser.close();

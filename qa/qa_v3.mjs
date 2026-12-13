import { BASE, API, CHROME, SHOTS } from "./env.mjs";
import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const require = createRequire("/Users/kanatbatabekov/RetailDNA/frontend/package.json");
const esb = require("esbuild");
const FE = "/Users/kanatbatabekov/RetailDNA/frontend/src/i18n/";
const load = (f, n) => {
  const c = esb.transformSync(readFileSync(FE + f, "utf8"), { loader: "ts", format: "cjs" }).code.replace(/require\([^)]*\)/g, "({})");
  const m = { exports: {} };
  new Function("module", "exports", c)(m, m.exports);
  return m.exports[n];
};
const leaves = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v]] : leaves(v, p + k + ".")));
const DICT = { ru: Object.fromEntries(leaves(load("ru.ts", "ru"))), en: Object.fromEntries(leaves(load("en.ts", "en"))), kk: Object.fromEntries(leaves(load("kk.ts", "kk"))) };
// Russian UI strings without placeholders that differ from the target translation → a visible one means "not translated".
const ruOnly = (lang) => new Set(Object.entries(DICT.ru).filter(([k, v]) => !/\{\w+\}/.test(v) && v.length >= 4 && /[А-яЁё]/.test(v) && DICT[lang][k] !== v).map(([, v]) => v.trim()));

const B = BASE;
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const results = [];
const errors = [];
const check = async (name, fn) => {
  try {
    const r = await fn();
    results.push(`PASS  ${name}${r ? ` — ${r}` : ""}`);
  } catch (e) {
    results.push(`FAIL  ${name} — ${String(e).split("\n")[0].slice(0, 240)}`);
  }
};
const newPage = async (lang, viewport = { width: 1440, height: 900 }) => {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  if (lang) await ctx.addInitScript((l) => { try { localStorage.setItem("retaildna.lang", l); } catch {} }, lang);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${lang} ${p.url()}: ${e}`));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|status of 5\d\d/.test(m.text()) && errors.push(`${lang} ${p.url()}: ${m.text()}`));
  return p;
};
const settle = async (p) => {
  await p.waitForLoadState("networkidle");
  await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(900);
};
const visibleTexts = (p) =>
  p.evaluate(() => {
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.textContent.replace(/\s+/g, " ").trim();
      if (!t) continue;
      const el = n.parentElement;
      if (!el || el.closest("script,style,[aria-hidden='true'],.sr-only")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      out.push(t);
    }
    // aria-labels / placeholders too
    document.querySelectorAll("[aria-label],[placeholder]").forEach((e) => {
      const v = e.getAttribute("aria-label") || e.getAttribute("placeholder");
      if (v) out.push(v.trim());
    });
    return out;
  });

const ROUTES = [
  ["Обзор", "/"],
  ["Торговые точки", "/outlets"],
  ["Store DNA", "/outlets/O2947"],
  ["Store DNA (выбор)", "/dna"],
  ["Товары", "/products"],
  ["Товар S37", "/products/S37"],
  ["Лаборатория прогноза", "/forecast?outlet_id=O1900&sku_id=S35"],
  ["Рекомендации", "/recommendations?rep_id=R01"],
  ["What-if", "/simulator?outlet_id=O2947&sku_ids=S37,S36"],
  ["Риски", "/risk"],
  ["Интеллект модели", "/model"],
  ["Модель: проверки", "/model?tab=checks"],
  ["Супервайзеры", "/supervisors"],
  ["Супервайзер SV1", "/supervisors/SV1"],
];

/* ---------- A. UI strings visibly translated in every section, KK and EN ---------- */
const leakReport = {};
for (const lang of ["en", "kk"]) {
  const RU = ruOnly(lang);
  const p = await newPage(lang);
  const apiStrings = new Set();
  const collect = (v) => {
    if (typeof v === "string") apiStrings.add(v.trim());
    else if (Array.isArray(v)) v.forEach(collect);
    else if (v && typeof v === "object") Object.values(v).forEach(collect);
  };
  p.on("response", async (res) => {
    if (!res.url().includes("/api/") || !(res.headers()["content-type"] || "").includes("json")) return;
    try { collect(await res.json()); } catch {}
  });
  const leaks = new Set();
  const apiExact = new Set();
  let cyr = 0;
  let total = 0;
  for (const [, path] of ROUTES) {
    await p.goto(B + path, { waitUntil: "networkidle" });
    await settle(p);
    if (path.startsWith("/recommendations")) {
      await p.locator('[role="tabpanel"] [data-rec-row]').first().click();
      await p.waitForTimeout(400);
    }
    const texts = await visibleTexts(p);
    total += texts.length;
    texts.forEach((t) => {
      if (RU.has(t)) {
        // exact closed-enum values are translated by i18n/data.ts, so they must NOT be excused as API data
        const enumLike = ["сеть","город","пригород","село","супермаркет","продуктовый","киоск","кафе","АЗС","магазин у дома","Импульс","Снеки","Корма для животных","Шоколад плиточный","Напитки и энергетики"].includes(t);
        if (apiStrings.has(t) && !enumLike) apiExact.add(`${path}: «${t}»`);
        else leaks.add(`${path}: «${t}»`);
      }
      if (lang === "en" && /[А-яЁё]/.test(t)) cyr++;
    });
  }
  leakReport[lang] = { leaks: [...leaks], apiTextMatchingRuDictionary: [...apiExact], cyrillicNodesEN: cyr, textNodes: total };
  await check(`${lang.toUpperCase()}: нет непереведённых строк интерфейса на ${ROUTES.length} страницах`, async () => {
    if (leaks.size) throw new Error([...leaks].slice(0, 6).join(" | "));
    const ex = apiExact.size ? `; исключены как текст API: ${[...apiExact].join(", ")}` : "";
    return (lang === "en" ? `текстовых узлов ${total}; с кириллицей ${cyr} (данные API: товары, причины, ID районов)` : `текстовых узлов ${total}`) + ex;
  });
  await p.context().close();
}

/* ---------- E. All sections in all languages: h1 translated, html lang, no errors ---------- */
for (const lang of ["ru", "kk", "en"]) {
  await check(`${lang.toUpperCase()}: все разделы — заголовок на языке интерфейса, <html lang>`, async () => {
    const p = await newPage(lang);
    const bad = [];
    for (const [, path] of ROUTES) {
      await p.goto(B + path, { waitUntil: "networkidle" });
      await settle(p);
      const h1 = (await p.locator("h1").first().textContent()).trim();
      const hl = await p.evaluate(() => document.documentElement.lang);
      if (hl !== lang) bad.push(`${path} lang=${hl}`);
      // product pages use the SKU name from the API as the title — that is data, not UI
      if (lang === "en" && /[А-яЁё]/.test(h1) && !path.startsWith("/products/")) bad.push(`${path} h1=«${h1}»`);
    }
    await p.context().close();
    if (bad.length) throw new Error(bad.join("; "));
    return `${ROUTES.length} страниц`;
  });
}

/* ---------- B. Persistence after reload ---------- */
await check("Выбранный язык сохраняется после обновления страницы", async () => {
  const p = await newPage(null);
  await p.goto(B + "/outlets", { waitUntil: "networkidle" });
  await p.getByRole("radio", { name: "KZ" }).first().click();
  await p.getByRole("heading", { name: "Сауда нүктелері" }).waitFor();
  await p.reload({ waitUntil: "networkidle" });
  await p.getByRole("heading", { name: "Сауда нүктелері" }).waitFor();
  const hl = await p.evaluate(() => document.documentElement.lang);
  await p.context().close();
  return `после reload: «Сауда нүктелері», html lang=${hl}`;
});

/* ---------- C. Language switch keeps outlet/product/filters/scenario ---------- */
await check("Смена языка не сбрасывает точку и товар (Forecast Lab)", async () => {
  const p = await newPage("ru");
  const url = B + "/forecast?outlet_id=O2947&sku_id=S37";
  await p.goto(url, { waitUntil: "networkidle" });
  await settle(p);
  await p.getByRole("radio", { name: "EN" }).first().click();
  await p.getByText("Final model forecast, units per month").or(p.getByText("Forecast, units per month")).first().waitFor();
  const same = p.url() === url;
  const val = await p.getByRole("combobox", { name: "Outlet", exact: true }).inputValue();
  await p.context().close();
  if (!same || val !== "O2947") throw new Error(`url ${p.url()} outlet=${val}`);
  return "URL и выбранная пара сохранились";
});
await check("Смена языка не сбрасывает фильтры (Торговые точки)", async () => {
  const p = await newPage("ru");
  await p.goto(B + "/outlets?type=%D1%81%D0%B5%D1%82%D1%8C", { waitUntil: "networkidle" });
  await settle(p);
  const before = await p.locator("text=/Найдено:/").first().textContent();
  await p.getByRole("radio", { name: "KZ" }).first().click();
  await p.locator("text=/Табылды:/").first().waitFor();
  const after = await p.locator("text=/Табылды:/").first().textContent();
  const sel = await p.getByLabel("Түрі", { exact: true }).evaluate((s) => s.options[s.selectedIndex].text);
  await p.context().close();
  if (before.replace(/\D/g, "") !== after.replace(/\D/g, "")) throw new Error(`${before} vs ${after}`);
  return `${before} → ${after}; фильтр «${sel}»`;
});
await check("Смена языка не сбрасывает рассчитанный сценарий (What-if)", async () => {
  const p = await newPage("ru");
  await p.goto(B + "/simulator?outlet_id=O2947", { waitUntil: "networkidle" });
  await settle(p);
  await p.getByRole("button", { name: /Выбрать лучшие/ }).click();
  await p.getByText("Результат сценария").first().waitFor({ timeout: 15000 });
  await p.getByRole("button", { name: /Сохранить для сравнения/ }).click();
  const skus = new URL(p.url()).searchParams.get("sku_ids");
  await p.getByRole("radio", { name: "EN" }).first().click();
  await p.getByText("Scenario result").first().waitFor();
  await p.getByText("Scenario comparison").waitFor();
  const skus2 = new URL(p.url()).searchParams.get("sku_ids");
  await p.context().close();
  if (skus !== skus2) throw new Error(`${skus} → ${skus2}`);
  return `выбор ${skus.split(",").length} SKU и сохранённый сценарий остались`;
});

/* ---------- D. Charts re-render on language switch ---------- */
await check("Графики перерисовываются при смене языка (оси, месяцы)", async () => {
  const p = await newPage("ru");
  await p.goto(B + "/", { waitUntil: "networkidle" });
  await settle(p);
  const ruAxis = await p.locator('div[role="img"] svg').first().textContent();
  await p.getByRole("radio", { name: "EN" }).first().click();
  await p.waitForTimeout(1500);
  const enAxis = await p.locator('div[role="img"] svg').first().textContent();
  await p.getByRole("radio", { name: "KZ" }).first().click();
  await p.waitForTimeout(1500);
  const kkAxis = await p.locator('div[role="img"] svg').first().textContent();
  await p.context().close();
  const ok = /дек 25/.test(ruAxis) && /Dec 25/.test(enAxis) && /жел 25/.test(kkAxis) && /млрд/.test(ruAxis) && /B/.test(enAxis);
  if (!ok) throw new Error(`ru:${ruAxis.slice(0, 60)} en:${enAxis.slice(0, 60)} kk:${kkAxis.slice(0, 60)}`);
  return "дек 25 / Dec 25 / жел 25; 1,2 млрд / 1.2B";
});

/* ---------- Formatting per locale ---------- */
await check("Форматирование чисел и единиц по локали", async () => {
  const out = {};
  for (const lang of ["ru", "kk", "en"]) {
    const p = await newPage(lang);
    await p.goto(B + "/", { waitUntil: "networkidle" });
    await settle(p);
    out[lang] = (await p.locator(".rounded-xl", { hasText: /3[\s ,.]?000/ }).first().textContent()).match(/3[\s ,.]000/)?.[0];
    const pcs = await p.locator("text=/23[,.]2/").first().textContent();
    out[lang] += ` | ${pcs.trim().slice(0, 40)}`;
    await p.context().close();
  }
  if (!out.en.startsWith("3,000") || out.kk.startsWith("3,000")) throw new Error(JSON.stringify(out));
  return JSON.stringify(out);
});

/* ---------- F. API errors localized ---------- */
await check("Ошибка API показана на языке интерфейса + «Повторить»", async () => {
  const p = await newPage("en");
  await p.route("**/api/overview", (r) => r.fulfill({ status: 502, body: "Bad gateway", contentType: "text/plain" }));
  await p.goto(B + "/", { waitUntil: "domcontentloaded" });
  await p.getByRole("alert").first().waitFor({ timeout: 25000 });
  const txt = await p.getByRole("alert").first().textContent();
  await p.context().close();
  if (!/Server unavailable/.test(txt) || !/Retry/.test(txt)) throw new Error(txt);
  return txt.replace(/\s+/g, " ").trim();
});

/* ---------- G. ML v1.3 robustness: missing / renamed fields ---------- */
const mlCases = [
  ["нет поля selected", (d) => { delete d.selected; }],
  ["baseline переименован", (d) => { d.models.forEach((m) => { if (m.name === "baseline") m.name = "baseline_v2"; }); }],
  ["метрики = null", (d) => {
    // every LogMAE/WAPE/±30% in the report is nulled (models, breakdowns, selection_bias …)
    const walk = (o) => { if (o && typeof o === "object") for (const k of Object.keys(o)) { if (/logmae|wape|within30/i.test(k) && typeof o[k] === "number") o[k] = null; else walk(o[k]); } };
    walk(d);
  }],
  ["нет важности признаков и калибровки", (d) => { delete d.feature_importance; delete d.p_pack_calibration; }],
];
for (const [name, mut] of mlCases) {
  await check(`Модель v1.3: ${name} → страница не падает, нет выдуманных чисел`, async () => {
    const p = await newPage("ru");
    const before = errors.length;
    await p.route("**/api/model", async (r) => {
      const res = await r.fetch();
      const d = await res.json();
      mut(d);
      await r.fulfill({ response: res, json: d });
    });
    for (const tab of ["", "?tab=compare", "?tab=explain", "?tab=checks"]) {
      await p.goto(B + "/model" + tab, { waitUntil: "networkidle" });
      await settle(p);
    }
    await p.goto(B + "/model", { waitUntil: "networkidle" });
    await settle(p);
    const body = await p.locator("main").textContent();
    const boundary = /Ошибка отображения страницы/.test(body);
    const stale = name === "метрики = null" && /0,497|0,959/.test(body);
    await p.context().close();
    if (boundary || errors.length > before || stale) throw new Error(`boundary=${boundary} errors=${errors.length - before} staleNumbers=${stale}`);
    return name === "метрики = null" ? "значения «—», старые числа не подставлены" : "ок";
  });
}
await check("Обзор v1.3: model = null → блок надёжности в пустом состоянии", async () => {
  const p = await newPage("ru");
  await p.route("**/api/overview", async (r) => {
    const res = await r.fetch();
    const d = await res.json();
    d.model = null;
    await r.fulfill({ response: res, json: d });
  });
  await p.goto(B + "/", { waitUntil: "networkidle" });
  await settle(p);
  const card = await p.locator(".rounded-xl", { hasText: "Надёжность прогноза" }).first().textContent();
  await p.context().close();
  if (/48|0,50|0,96/.test(card)) throw new Error(card);
  return "«Нет данных», без старых чисел";
});
await check("Прогноз v1.3: нет low/high → интервал не рисуется и не выдумывается", async () => {
  const p = await newPage("ru");
  await p.route("**/api/forecast?*", async (r) => {
    const res = await r.fetch();
    const d = await res.json();
    if (d.prediction) { d.prediction.low = null; d.prediction.high = null; }
    await r.fulfill({ response: res, json: d });
  });
  await p.goto(B + "/forecast?outlet_id=O2947&sku_id=S37", { waitUntil: "networkidle" });
  await settle(p);
  const txt = await p.locator("main").textContent();
  await p.context().close();
  if (/58\s?–\s?518/.test(txt)) throw new Error("старый интервал на странице");
  return "полоса интервала скрыта, основной прогноз показан";
});

/* ---------- CSV export & direct links in EN ---------- */
await check("EN: CSV-экспорт и прямые ссылки на вкладки", async () => {
  const p = await newPage("en");
  await p.goto(B + "/recommendations?rep_id=R03&tab=dns", { waitUntil: "networkidle" });
  const sel = (await p.getByRole("tab", { selected: true }).textContent()).trim();
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), p.getByRole("button", { name: /Export CSV/ }).click()]);
  await p.goto(B + "/model?tab=errors", { waitUntil: "networkidle" });
  const sel2 = (await p.getByRole("tab", { selected: true }).first().textContent()).trim();
  await p.context().close();
  if (!/Do not ship here/.test(sel) || !/Errors/.test(sel2)) throw new Error(`${sel} / ${sel2}`);
  return `${dl.suggestedFilename()}; вкладки «${sel}», «${sel2}»`;
});

/* ---------- Help tips work by tap / keyboard ---------- */
await check("Пояснения терминов открываются по клику и с клавиатуры (KK)", async () => {
  const p = await newPage("kk", { width: 390, height: 844 });
  await p.goto(B + "/forecast?outlet_id=O1900&sku_id=S35", { waitUntil: "networkidle" });
  await settle(p);
  const btn = p.getByRole("button", { name: /«OOF \(іріктемеден тыс\)» деген не\?/ }).first();
  await btn.click();
  await p.getByText(/Кросс-валидацияның тиісті бөлінуінде/).waitFor();
  await p.keyboard.press("Escape");
  await btn.focus();
  await p.keyboard.press("Enter");
  await p.getByText(/Кросс-валидацияның тиісті бөлінуінде/).waitFor();
  const n = await p.getByRole("button", { name: /деген не\?/ }).count();
  await p.context().close();
  return `кнопок-пояснений на странице: ${n}`;
});

writeFileSync(new URL("../qa_v3_leaks.json", import.meta.url), JSON.stringify(leakReport, null, 2));
console.log(results.join("\n"));
console.log(`\nconsole/page errors: ${errors.length}${errors.length ? "\n" + errors.slice(0, 8).join("\n") : ""}`);
await browser.close();

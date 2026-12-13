// Commercial blocks (API_COMMERCIAL.md): real-API behaviour without the module + contract-shaped responses for every
// critical optimizer state. Contract mocks are clearly synthetic; numbers come from the real /api/reps where possible.
import { BASE, API, CHROME, SHOTS } from "./env.mjs";
import { chromium } from "playwright-core";
import fs from "node:fs";
const OUT = SHOTS + "/commercial"; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const out = [], errs = [];
const check = async (n, fn) => { try { out.push(`PASS  ${n}${(await fn()) ?? ""}`); } catch (e) { out.push(`FAIL  ${n} — ${String(e).split("\n")[0].slice(0, 260)}`); } };
const rep = await (await fetch(API + "/api/reps/R01")).json();

const block = (data, extra = {}) => ({ available: true, provenance: "scenario", status: "accepted", headline_ru: null, notes_ru: ["Метод: MILP по ТП."], assumptions_ru: ["Сценарий не меняет сабмит."], source: "artifacts/commercial/x.json", data, ...extra });
const totals = (rows) => ({ placements: rows.length, expected_value_kzt: rows.reduce((a, r) => a + r.expected_value_kzt, 0), budget_used_kzt: rows.reduce((a, r) => a + r.first_pack_cost_kzt, 0), expected_risk_kzt: rows.reduce((a, r) => a + r.expected_frozen_kzt, 0) });
const baseRows = rep.new.map((r, i) => ({ rep_id: "R01", rank: i + 1, outlet_id: r.outlet_id, sku_id: r.sku_id, sku_name: r.sku_name, group: r.group, outlet_type: r.outlet_type, units: r.units, amount_kzt: r.amount_kzt, p_pack: r.p_pack ?? 0.9, expected_value_kzt: r.expected_value_kzt, first_pack_cost_kzt: r.min_pack * r.price_kzt, expected_frozen_kzt: (1 - (r.p_pack ?? 0.9)) * r.min_pack * r.price_kzt, in_official_plan: true }));
const BASE_T = totals(baseRows);
function optimizeResp(mode, req) {
  if (mode === "infeasible") return block({ status: "infeasible", feasible: false, summary: { ...totals([]), solve_ms: 12, mip_gap: null, n_candidates: 900, baseline: BASE_T }, tradeoff: null, limits: req, limit_usage: [], by_rep: [], by_group: [], rows: [] });
  if (mode === "unbounded" || mode === "error") return block({ status: mode, feasible: false, summary: { ...totals([]), solve_ms: 3, mip_gap: null, n_candidates: 900, baseline: BASE_T }, tradeoff: null, limits: req, limit_usage: [], by_rep: [], by_group: [], rows: [] });
  const rows = mode === "empty" ? [] : baseRows.slice(0, 8);
  const tt = totals(rows);
  const gap = mode === "optimal" ? 0 : mode === "tl_null" ? null : mode === "tl_gap" ? 0.0123 : 0;
  const status = mode.startsWith("tl") ? "time_limit" : "optimal";
  return block({
    status, feasible: true,
    summary: { ...tt, solve_ms: 1500, mip_gap: gap, n_candidates: 900, baseline: BASE_T },
    tradeoff: { n: tt.placements - BASE_T.placements, ev_kzt: tt.expected_value_kzt - BASE_T.expected_value_kzt, budget_kzt: tt.budget_used_kzt - BASE_T.budget_used_kzt, risk_kzt: tt.expected_risk_kzt - BASE_T.expected_risk_kzt, ev_lost_per_1000_kzt_budget_saved: 812.5, ev_lost_per_1_kzt_risk_reduced: null, added_vs_official: 0, dropped_vs_official: BASE_T.placements - tt.placements },
    limits: req,
    limit_usage: req.budget_kzt != null ? [{ rep_id: req.rep_id ?? null, budget_limit_kzt: req.budget_kzt, budget_used_kzt: tt.budget_used_kzt, budget_remaining_kzt: req.budget_kzt - tt.budget_used_kzt, risk_limit_kzt: null, risk_used_kzt: tt.expected_risk_kzt, risk_remaining_kzt: null }] : [],
    by_rep: [{ rep_id: "R01", n: tt.placements, ev_kzt: tt.expected_value_kzt, budget_kzt: tt.budget_used_kzt, risk_kzt: tt.expected_risk_kzt }], by_group: [], rows,
  });
}
const frontier = block({ points: [0.2, 0.4, 0.6, 0.8, 1].map((f) => ({ fraction: f, budget_limit_kzt: BASE_T.budget_used_kzt * 30 * f, expected_value_kzt: BASE_T.expected_value_kzt * 30 * Math.sqrt(f), placements: Math.round(450 * f), budget_used_kzt: BASE_T.budget_used_kzt * 30 * f * 0.98, expected_risk_kzt: BASE_T.expected_risk_kzt * 30 * f, status: "optimal", mip_gap: 0 })), curves: {} });
const replay = block({ period_ru: "июнь–август 2026", history: { n_placements: 5000, fail_share: 0.55, frozen_kzt: 9e6, by_group: [], by_cohort: [] }, filter: { auc: 0.71, threshold: 0.5, frozen_removed_share: 0.42, sales_kept_share: 0.83, placements_kept_share: 0.6, ci95: { auc: [0.69, 0.73], frozen_removed_share: [0.38, 0.46], sales_kept_share: [0.8, 0.86] } }, money: { rep_policy: { label_ru: "Как ставили ТП", placements: 3000, frozen_kzt: 5e6, shipments_kzt: 2e7, utility_kzt: 1.5e7 }, model_filter: { label_ru: "Фильтр модели", placements: 1800, frozen_kzt: 2e6, shipments_kzt: 1.7e7, utility_kzt: 1.5e7 + 4184370 }, group_rule: { label_ru: "Правило по группе", placements: 2400, frozen_kzt: 4e6, shipments_kzt: 1.8e7, utility_kzt: 1.4e7 }, utility_gain_kzt: 4184370, utility_gain_ci95_kzt: [3.1e6, 5.2e6] }, by_group: [], threshold_curve: [0.3, 0.4, 0.5, 0.6, 0.7].map((t) => ({ threshold: t, frozen_removed_share: t * 0.8, sales_kept_share: 1 - t * 0.3, placements_kept_share: 1 - t * 0.7 })), criterion: { auc_min: 0.65, frozen_removed_min: 0.3, sales_kept_min: 0.75, passed: true }, reproducibility: { command: "python -m ml.commercial replay", verified_clean_checkout: true, commit: null, runtime_s: 40 } }, { provenance: "historical", headline_ru: "Фильтр модели убирает 42% заморозки, сохраняя 83% отгрузок" });
const S = (p) => ({ pairs_checked: 1000, outlets_checked: 400, precision_pairs: p, false_refusal_share_pairs: 1 - p, precision_outlets: p - 0.02, false_refusal_share_outlets: 0.1, outlets_all_correct_share: 0.8, false_refusals: 116, false_refusal_kzt: 2.3e6, recall_dead: 0.7 });
const dns = block({ faq_criterion_ru: "Доля пар из списка, которые не отгрузили бы минимальную партию за 2 мес.", observed: { ...S(0.884), ci95: { precision_pairs: [0.86, 0.9], precision_outlets: [0.84, 0.89], recall_dead: [0.65, 0.75] }, cutoffs: ["2026-06"], horizon_months: 2, by_cutoff: [], by_reason: [], by_group: [], by_type: [], baselines: { starter_10w: S(0.7), random_stocked_pair: { share_below_min_pack: 0.3 } } }, current_list: { provenance: "forecast", stocked_rows: 9000, trap_rows: 827, stocked_by_reason: {}, expected_precision_pairs_estimate: 0.9, estimate_note_ru: "Оценка по истории." }, forecast_only: { provenance: "forecast", pairs: 827, outlets: 500, expected_correct_share: 0.8, p_pack_mean: 0.2 }, arithmetic_check: { rows: 9827, amount_errors: 0, kg_errors: 0 }, rules_compare: { rules: { R0: { rule_ru: "старое правило", all_cutoffs: S(0.884), holdout_2026_08_09: S(0.88) }, R1: { rule_ru: "пауза → проверить причину", all_cutoffs: S(0.942), holdout_2026_08_09: S(0.955) }, R2: { rule_ru: "строже", all_cutoffs: S(0.95), holdout_2026_08_09: S(0.93) } }, choice: { rule: "R1", why_ru: "Выбрано R1: выше точность без потери полноты." }, reduction_vs_R0_kzt: { R1: 1.1e6, R2: 1.4e6, note_ru: "" }, criterion_ru: "", caveats_ru: [] } }, { provenance: "historical", headline_ru: "88,4% пар из списка действительно не отгрузили бы партию" });
const intervals = block({ nominal: 0.8, coverage: 0.792, below_p10: 0.1, above_p90: 0.108, pinball: { units: {}, log: {} }, by_group: [{ group: "Импульс", coverage: 0.81 }] }, { provenance: "forecast", status: "report_only" });
const season = block({ month: "2026-12", rows: 36568, total: { avg_jun_nov_kzt: 9.1e8, dec_kzt: 9.6e8, change_share: 0.055 }, by_group: [{ group: "Импульс", season_factor: 1.08, visit_factor: 0.97, avg_jun_nov_kzt: 2.3e8, dec_kzt: 2.4e8, change_share: 0.047 }] }, { assumptions_ru: ["Сезон декабря 2026 повторит декабрь 2025.", "В plan.csv не внесён."] });
const index = Object.fromEntries(["replay", "dns-quality", "intervals-quality", "frontier", "season"].map((k) => [k, { available: true, status: "accepted", provenance: "scenario", headline_ru: null }]));

async function page({ lang = "ru", w = 1440, h = 900, mock = true, unavailable = [], opt = { mode: "optimal", delay: 0 }, quantiles = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700 });
  await ctx.addInitScript((l) => localStorage.setItem("retaildna.lang", l), lang);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|status of 4\d\d|status of 5\d\d/.test(m.text()) && errs.push(m.text()));
  p.bodies = [];
  if (mock) {
    const send = (r, j, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(j) });
    const hid = (j, k) => (unavailable.includes(k) ? { ...j, available: false, data: null } : j);
    await p.route("**/api/commercial", (r) => send(r, index));
    await p.route("**/api/commercial/replay", (r) => send(r, hid(replay, "replay")));
    await p.route("**/api/commercial/dns-quality", (r) => send(r, hid(dns, "dns-quality")));
    await p.route("**/api/commercial/intervals-quality", (r) => send(r, hid(intervals, "intervals-quality")));
    await p.route("**/api/commercial/season", (r) => send(r, hid(season, "season")));
    await p.route("**/api/commercial/optimize/frontier", (r) => send(r, hid(frontier, "frontier")));
    await p.route("**/api/commercial/optimize", async (r) => {
      const req = JSON.parse(r.request().postData() || "{}"); p.bodies.push(req);
      const o = typeof opt === "function" ? opt(req, p.bodies.length) : opt;
      if (o.delay) await new Promise((res) => setTimeout(res, o.delay));
      if (o.http) return send(r, { detail: o.http === 422 ? "budget_kzt: Input should be greater than or equal to 0" : "Unknown rep_id" }, o.http).catch(() => {});
      return send(r, optimizeResp(o.mode, req)).catch(() => {});
    });
    if (quantiles) await p.route("**/api/reps/R01", async (r) => { const res = await r.fetch(); const j = await res.json(); j.new = j.new.map((x) => ({ ...x, p10_units: +(x.units * 0.4).toFixed(2), p50_units: +(x.units * 0.93).toFixed(2), p90_units: +(x.units * 2.1).toFixed(2) })); await r.fulfill({ response: res, json: j }); });
  }
  return p;
}
const openOpt = async (p) => { await p.goto(BASE + "/recommendations?rep_id=R01&tab=optimize", { waitUntil: "networkidle" }); await p.locator("[data-optimizer]").waitFor(); };
const run = async (p) => { await p.getByRole("button", { name: "Рассчитать план" }).click(); };
const status = (p) => p.locator("[data-opt-status]").getAttribute("data-opt-status");

await check("Реальный API без модуля: вкладка оптимизатора и коммерческие блоки скрыты, ошибок нет", async () => {
  const p = await page({ mock: false });
  await p.goto(BASE + "/recommendations?rep_id=R01", { waitUntil: "networkidle" });
  const tab = await p.locator("[data-tab-optimize]").count();
  await p.goto(BASE + "/risk", { waitUntil: "networkidle" });
  const blocks = await p.locator("[data-commercial]").count();
  await p.goto(BASE + "/recommendations?rep_id=R01&tab=optimize", { waitUntil: "networkidle" });
  const fellBack = /tab=optimize/.test(p.url()) ? await p.locator("[data-optimizer]").count() : 0;
  await p.context().close();
  if (tab || blocks || fellBack) throw new Error(`tab=${tab} blocks=${blocks} optimizer=${fellBack}`);
  return " — вкладки нет, блоков нет, ?tab=optimize → «Новые постановки»";
});

for (const [mode, expectStatus, text] of [
  ["optimal", "optimal", /Разрыв оптимальности 0\s?%/],
  ["tl_null", "time_limit", /Оценка разрыва оптимальности неизвестна/],
  ["tl_gap", "time_limit", /Разрыв оптимальности не больше 1,2\s?%/],
  ["infeasible", "infeasible", /При заданных ограничениях план построить нельзя/],
  ["unbounded", "unbounded", /Постановка задачи некорректна/],
  ["error", "error", /Расчёт не выполнен/],
  ["empty", "optimal", /Допустимый пустой план/],
]) {
  await check(`Оптимизатор: ${mode}`, async () => {
    const p = await page({ opt: { mode } });
    await openOpt(p);
    await p.getByLabel("Бюджет первых партий, ₸").fill("500000");
    await run(p);
    await p.locator("[data-opt-status]").waitFor();
    const st = await status(p);
    const body = await p.locator("[data-optimizer]").innerText();
    const rows = await p.locator("[data-opt-rows]").count();
    const wrong0 = mode === "tl_null" && /Разрыв оптимальности 0/.test(body);
    if (mode === "optimal" || mode === "tl_gap") await p.waitForTimeout(700); // chart animation
    if (mode === "optimal" || mode === "tl_gap") await p.screenshot({ path: `${OUT}/opt_${mode}.png`, fullPage: true });
    await p.context().close();
    if (st !== expectStatus) throw new Error(`status ${st}`);
    if (!text.test(body)) throw new Error(`нет текста ${text}`);
    if (wrong0) throw new Error("mip_gap=null показан как 0 %");
    if (["infeasible", "unbounded", "error", "empty"].includes(mode) && rows) throw new Error("таблица при пустом/недопустимом плане");
    if (mode === "optimal" && !rows) throw new Error("нет таблицы постановок");
    return ` — ${st}${mode === "optimal" ? ", таблица 8 строк, сравнение с исходным планом" : ""}`;
  });
}

await check("Оптимизатор: расход и остаток бюджета, сравнение с исходным, кривая компромисса", async () => {
  const p = await page({ opt: { mode: "optimal" } });
  await openOpt(p);
  const frontierBefore = await p.locator("[data-opt-frontier]").count();
  await p.getByLabel("Бюджет первых партий, ₸").fill("500000");
  await run(p); await p.locator("[data-opt-status]").waitFor(); await p.waitForTimeout(500);
  const usage = await p.locator("[data-opt-usage]").innerText();
  const kpi = await p.locator('[data-opt-kpi="n"]').innerText();
  const body = p.bodies.at(-1);
  await p.context().close();
  if (!/500\s?000/.test(usage.replace(/ | /g, " ")) || !/Остаток/.test(usage)) throw new Error(`usage: ${usage}`);
  if (!/исходный план: 15/.test(kpi)) throw new Error(`kpi: ${kpi}`);
  if (!frontierBefore) throw new Error("нет кривой компромисса");
  if (body.scope !== "per_rep" || body.rep_id !== "R01" || body.budget_kzt !== 500000 || body.max_risk_kzt !== null || body.min_p !== 0.5 || body.max_per_rep !== 15) throw new Error(JSON.stringify(body));
  return ` — запрос ${JSON.stringify(body)}`;
});

await check("Оптимизатор: вся команда, лимиты на всю команду → scope=total, rep_id=null", async () => {
  const p = await page({ opt: { mode: "optimal" } });
  await openOpt(p);
  await p.getByRole("radio", { name: "Вся команда" }).or(p.getByRole("button", { name: "Вся команда" })).first().click();
  await p.getByRole("radio", { name: "на всю команду" }).or(p.getByRole("button", { name: "на всю команду" })).first().click();
  await p.getByLabel("Лимит ожидаемой заморозки, ₸").fill("2000000");
  await run(p); await p.locator("[data-opt-status]").waitFor();
  const body = p.bodies.at(-1); await p.context().close();
  if (body.scope !== "total" || body.rep_id !== null || body.max_risk_kzt !== 2000000 || body.budget_kzt !== null) throw new Error(JSON.stringify(body));
  return ` — ${JSON.stringify(body)}`;
});

await check("Оптимизатор: проверка ввода (отрицательный бюджет, max_per_rep>15) — запрос не отправляется", async () => {
  const p = await page();
  await openOpt(p);
  await p.getByLabel("Бюджет первых партий, ₸").fill("-5");
  await p.getByLabel("Новых на ТП, не больше").fill("20");
  await run(p); await p.waitForTimeout(400);
  const n = p.bodies.length; const txt = await p.locator("[data-optimizer]").innerText(); await p.context().close();
  if (n) throw new Error("запрос отправлен");
  if (!/неотрицательное число/.test(txt) || !/от 0 до 15/.test(txt)) throw new Error("нет сообщений проверки");
});

for (const code of [422, 404]) {
  await check(`Оптимизатор: HTTP ${code} → понятная ошибка, без падения`, async () => {
    const p = await page({ opt: { http: code } });
    await openOpt(p); await run(p);
    await p.locator(`[data-opt-error="${code}"]`).waitFor({ timeout: 8000 });
    const t = await p.locator(`[data-opt-error="${code}"]`).innerText(); await p.context().close();
    return ` — «${t.replace(/\s+/g, " ").slice(0, 80)}»`;
  });
}

await check("Оптимизатор: быстрые повторные запуски — показан ответ последнего запроса; смена параметров помечается", async () => {
  // 1st request slow (infeasible), 2nd fast (optimal): the stale slow answer must not win
  const p = await page({ opt: (req, n) => (n === 1 ? { mode: "infeasible", delay: 2000 } : { mode: "optimal", delay: 100 }) });
  await openOpt(p);
  await p.getByLabel("Бюджет первых партий, ₸").fill("100");
  await run(p); await p.waitForTimeout(200);
  await p.getByLabel("Бюджет первых партий, ₸").fill("500000");
  await run(p); await p.waitForTimeout(2600);
  const st = await status(p);
  await p.getByLabel("Бюджет первых партий, ₸").fill("400000");
  const stale = await p.locator("[data-opt-stale]").count();
  await p.context().close();
  if (st !== "optimal") throw new Error(`показан ${st}`);
  if (!stale) throw new Error("нет пометки об изменённых параметрах");
  return " — итог optimal (ответ 2-го запроса), пометка «Параметры изменены» есть";
});

await check("Блоки: Replay, Do Not Sell (R1 подписан как экспериментальный), интервалы, сезон с допущениями", async () => {
  const p = await page();
  await p.goto(BASE + "/risk", { waitUntil: "networkidle" });
  await p.locator('[data-commercial="replay"]').waitFor();
  const r = await p.locator('[data-commercial="replay"]').innerText();
  const d = await p.locator('[data-commercial="dns-quality"]').innerText();
  await p.screenshot({ path: `${OUT}/risk_blocks.png`, fullPage: true });
  await p.goto(BASE + "/model", { waitUntil: "networkidle" });
  const iq = await p.locator('[data-commercial="intervals-quality"]').innerText();
  await p.goto(BASE + "/recommendations?rep_id=R01&tab=current", { waitUntil: "networkidle" });
  const se = await p.locator('[data-commercial="season"]').innerText();
  await p.screenshot({ path: `${OUT}/season.png` });
  await p.context().close();
  const need = [[r, /\+4,2 млн ₸/], [r, /факт/], [r, /не прибыль/], [d, /88,4\s?%/], [d, /экспериментальный ретроспективный результат/], [d, /не выручка/], [d, /прогноз/], [iq, /79,2\s?%/], [iq, /не заменяет/], [se, /сценарий/], [se, /повторит декабрь 2025/]];
  const miss = need.filter(([txt, re]) => !re.test(txt)).map(([, re]) => String(re));
  if (miss.length) throw new Error("нет: " + miss.join(", "));
  return " — подписи происхождения, статусы и допущения на месте";
});

await check("available=false → блоки скрыты", async () => {
  const p = await page({ unavailable: ["replay", "dns-quality", "season", "intervals-quality", "frontier"] });
  await p.goto(BASE + "/risk", { waitUntil: "networkidle" });
  const n1 = await p.locator("[data-commercial]").count();
  await openOpt(p);
  const fr = await p.locator("[data-opt-frontier]").count();
  await p.context().close();
  if (n1 || fr) throw new Error(`blocks=${n1} frontier=${fr}`);
});

await check("P10–P90 рядом с точечным прогнозом (точечный не заменён медианой)", async () => {
  const p = await page({ quantiles: true });
  await p.goto(BASE + "/recommendations?rep_id=R01", { waitUntil: "networkidle" });
  await p.locator("[data-rec-row]").first().click();
  await p.getByRole("dialog").locator("[data-quantiles]").waitFor();
  const q = await p.getByRole("dialog").locator("[data-quantiles]").innerText();
  const point = await p.getByRole("dialog").innerText();
  await p.screenshot({ path: `${OUT}/drawer_p10_p90.png` });
  await p.context().close();
  const u = rep.new[0].units;
  const ptxt = String(Math.round(u));
  if (!/P10–P90/.test(q)) throw new Error(q);
  if (!point.includes(ptxt)) throw new Error(`точечный прогноз ${ptxt} не найден`);
  return ` — «${q.replace(/\s+/g, " ")}», точечный ${ptxt} шт сохранён`;
});

for (const [lang, w] of [["kk", 1440], ["en", 1440], ["ru", 390]]) {
  await check(`Оптимизатор ${lang.toUpperCase()} ${w}px: перевод, без горизонтальной прокрутки`, async () => {
    const p = await page({ lang, w, h: w < 700 ? 844 : 900, opt: { mode: "tl_null" } });
    await p.goto(BASE + "/recommendations?rep_id=R01&tab=optimize", { waitUntil: "networkidle" });
    await p.locator("[data-optimizer]").waitFor();
    await p.locator("[data-optimizer] button.bg-primary").first().click();
    await p.locator("[data-opt-status]").waitFor(); await p.waitForTimeout(400);
    const hs = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    const txt = await p.locator("[data-optimizer]").innerText();
    await p.screenshot({ path: `${OUT}/opt_${lang}_${w}.png`, fullPage: true });
    await p.context().close();
    if (hs) throw new Error("горизонтальная прокрутка");
    if (lang !== "ru" && /Рассчитать план|Достигнут лимит/.test(txt)) throw new Error("русский текст интерфейса");
  });
}

console.log(out.join("\n"));
console.log("console/page errors:", errs.length, errs.slice(0, 3));
await b.close();

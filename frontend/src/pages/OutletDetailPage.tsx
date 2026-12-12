import { useEffect, useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import type { EChartsOption } from "echarts";
import { ArrowLeft, Ban, CalendarClock, FlaskConical, PackageCheck, PackageSearch, SlidersHorizontal, Store, Wallet, AlertTriangle, Activity, Sparkle } from "lucide-react";
import { useOutlet } from "@/hooks/queries";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { EmptyState, ErrorState } from "@/components/States";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { ChartCard } from "@/components/charts/ChartCard";
import { EChart } from "@/components/charts/EChart";
import { hBarOption, monthlyAmountUnitsOption } from "@/components/charts/builders";
import { chartColors, legendCommon, baseTooltip, FONT } from "@/components/charts/theme";
import { ProductMatrix } from "@/features/outlets/ProductMatrix";
import { RecommendationList } from "@/features/recommendations/RecommendationList";
import { fmtDate, fmtMoneyCompact, fmtNumber, fmtPct, fmtQty, fmtRatio, fmtKg } from "@/utils/format";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";
import { STORAGE } from "@/config/storage";
import type { DnaPoint, OutletGroupShare, OutletMonthly, OutletProduct, OutletRisk, Recommendation, SimilarOutlet } from "@/types/api";


function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-ink-faint">{label}</div>
      <div className="truncate text-[13px] font-medium text-ink">{value}</div>
    </div>
  );
}

/** Break long group names onto two lines for the radar. */
function wrapLabel(s: string): string {
  if (s.length <= 10 || !s.includes(" ")) return s;
  const mid = s.length / 2;
  let best = -1;
  for (let i = 0; i < s.length; i++) if (s[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? s : s.slice(0, best) + "\n" + s.slice(best + 1);
}

const RISK_ICON: Record<string, typeof Ban> = { do_not_sell: Ban, verify: PackageSearch, irregular: Activity, new_outlet: Sparkle };

export default function OutletDetailPage() {
  const { id = "" } = useParams();
  const t = useT();
  const { data, isLoading, error, refetch } = useOutlet(id);

  useEffect(() => {
    if (data?.outlet?.outlet_id) localStorage.setItem(STORAGE.lastOutlet, data.outlet.outlet_id);
  }, [data?.outlet?.outlet_id]);

  const monthly = arr<OutletMonthly>(data?.monthly);
  const dna = arr<DnaPoint>(data?.dna);
  const groups = arr<OutletGroupShare>(data?.groups);
  const products = arr<OutletProduct>(data?.products);
  const recs = arr<Recommendation>(data?.recommendations);
  const similar = arr<SimilarOutlet>(data?.similar);
  const risks = arr<OutletRisk>(data?.risks);

  const monthlyOpt = useMemo(() => {
    const opt = monthlyAmountUnitsOption(
      monthly.map((m) => m.month),
      monthly.map((m) => m.amount_kzt),
      monthly.map((m) => m.units),
      { amountLabel: t("common.amount"), unitsLabel: t("common.units") },
    );
    // Color forecast/scenario bars differently if the API ever includes them.
    const s0 = (opt.series as { data: unknown[] }[])[0];
    s0.data = monthly.map((m) => ({
      value: m.amount_kzt,
      itemStyle: { color: m.kind === "forecast" ? chartColors.forecast : m.kind === "scenario" ? chartColors.scenario : chartColors.historical },
    }));
    return opt;
  }, [monthly, t]);

  const radarOpt = useMemo<EChartsOption>(() => {
    const max = Math.max(2, ...dna.map((d) => d.index ?? 0)) * 1.1;
    return {
      tooltip: {
        ...baseTooltip,
        trigger: "item",
        formatter: () =>
          dna.map((d) => `${d.group}: <b>${fmtRatio(d.index)}</b> <span style="color:#64748B">${d.label ?? ""}</span>`).join("<br/>"),
      },
      legend: { ...legendCommon, bottom: 0, data: [t("outlet.thisOutlet"), t("outlet.peers")] },
      radar: {
        radius: "58%",
        center: ["50%", "48%"],
        indicator: dna.map((d) => ({ name: d.group, max })),
        axisName: { color: chartColors.ink, fontSize: 11, fontFamily: FONT, formatter: (n?: string) => wrapLabel(n ?? "") },
        splitLine: { lineStyle: { color: chartColors.line } },
        splitArea: { areaStyle: { color: ["#FFFFFF", "#F9FAFB"] } },
        axisLine: { lineStyle: { color: chartColors.line } },
      },
      series: [
        {
          type: "radar",
          symbolSize: 4,
          data: [
            {
              name: t("outlet.peers"),
              value: dna.map(() => 1),
              lineStyle: { color: chartColors.faint, type: "dashed", width: 1.5 },
              itemStyle: { color: chartColors.faint },
              areaStyle: { opacity: 0 },
            },
            {
              name: t("outlet.thisOutlet"),
              value: dna.map((d) => d.index),
              lineStyle: { color: chartColors.forecast, width: 2 },
              itemStyle: { color: chartColors.forecast },
              areaStyle: { color: chartColors.forecast, opacity: 0.15 },
            },
          ],
        },
      ],
    };
  }, [dna, t]);

  const sharesOpt = useMemo(
    () =>
      hBarOption(
        groups.map((g) => g.group),
        [
          { name: t("outlet.thisOutlet"), data: groups.map((g) => g.share), color: chartColors.historical },
          { name: t("outlet.peers"), data: groups.map((g) => g.peer_share), color: chartColors.historicalLight },
        ],
        { valueFormat: (v) => fmtPct(v, 0), legend: true },
      ),
    [groups, t],
  );

  if (isLoading) return <PageSkeleton />;
  if (error || !data?.outlet) {
    return (
      <>
        <PageHeader title={`${t("outlet.titlePrefix")} ${id}`} />
        <Card>
          <ErrorState error={error ?? new Error(t("common.notFound"))} onRetry={() => refetch()} />
        </Card>
      </>
    );
  }
  const o = data.outlet;

  return (
    <div className="space-y-4">
      <Link to="/outlets" className="inline-flex items-center gap-1 text-[12.5px] text-ink-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.outlets")}
      </Link>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Store className="h-5 w-5 text-ink-faint" />
            {t("outlet.titlePrefix")} {o.outlet_id}
          </span>
        }
        subtitle={`${o.type} · ${o.locality}${o.district ? `, ${o.district}` : ""}`}
        badges={
          <>
            <Badge tone="outline">{o.type}</Badge>
            {o.is_key_account && <Badge tone="secondary">{t("common.keyAccount")}</Badge>}
            {o.is_new && <Badge tone="primary">{t("common.newOutlet")}</Badge>}
            {o.top_group && <Badge tone="neutral">{o.top_group}</Badge>}
          </>
        }
        actions={
          <>
            <Link
              to={`/forecast?outlet_id=${encodeURIComponent(o.outlet_id)}`}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink hover:bg-canvas"
            >
              <FlaskConical className="h-4 w-4" /> {t("outlet.openForecast")}
            </Link>
            <Link
              to={`/simulator?outlet_id=${encodeURIComponent(o.outlet_id)}`}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-white hover:bg-primary-strong"
            >
              <SlidersHorizontal className="h-4 w-4" /> {t("outlet.openSimulator")}
            </Link>
          </>
        }
      />

      <Card className="grid grid-cols-2 gap-4 px-5 py-4 sm:grid-cols-4 xl:grid-cols-8">
        <Fact label={t("common.district")} value={o.district || "—"} />
        <Fact label={t("common.locality")} value={o.locality || "—"} />
        <Fact label={t("outlet.area")} value={o.area_m2 != null ? `${fmtNumber(o.area_m2)} м²` : "—"} />
        <Fact label={t("outlet.checkouts")} value={o.checkouts != null ? fmtNumber(o.checkouts) : "—"} />
        <Fact label={t("outlet.opened")} value={fmtDate(o.opened_at)} />
        <Fact
          label={t("common.rep")}
          value={
            <Link className="link" to={`/recommendations?rep_id=${encodeURIComponent(o.rep_id)}`}>
              {o.rep_name || o.rep_id}
            </Link>
          }
        />
        <Fact
          label={t("common.supervisor")}
          value={
            o.supervisor_id ? (
              <Link className="link" to={`/supervisors/${encodeURIComponent(o.supervisor_id)}`}>
                {o.supervisor_id}
              </Link>
            ) : (
              "—"
            )
          }
        />
        <Fact label={t("outlet.orderInterval")} value={o.order_interval_days != null ? `${fmtNumber(o.order_interval_days, 0)} ${t("outlet.days")}` : "—"} />
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          icon={<Wallet className="h-4 w-4" />}
          kind="historical"
          label={t("outlet.kpiAmount")}
          value={o.amount_month}
          format={fmtMoneyCompact}
          sub={`${fmtKg(o.kg_month)} ${t("common.perMonth")}`}
        />
        <KpiCard
          icon={<PackageCheck className="h-4 w-4" />}
          kind="historical"
          label={t("outlet.kpiUnits")}
          value={o.units_month}
          format={(n) => `${fmtQty(n)} шт`}
          sub={`${t("outlet.monthsActive")}: ${fmtNumber(o.months_active)} · ${t("outlet.firstShipment")}: ${fmtDate(o.first_shipment)}`}
        />
        <KpiCard
          icon={<CalendarClock className="h-4 w-4" />}
          label={t("outlet.kpiSkus")}
          value={o.n_skus}
          format={(n) => `${fmtNumber(n)} / ${fmtNumber(products.length || 40)}`}
          sub={`${t("riskPage.do_not_sell")}: ${fmtNumber(o.n_dns)}`}
        />
        <KpiCard
          accent="forecast"
          kind="forecast"
          icon={<FlaskConical className="h-4 w-4" />}
          label={t("outlet.kpiPotential")}
          value={o.potential_amount}
          format={fmtMoneyCompact}
          sub={t("outlet.kpiPotentialSub", { n: fmtNumber(o.n_opportunities) })}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title={t("outlet.monthlyTitle")}
          actions={<KindBadge kind="historical" />}
          isEmpty={!monthly.length}
          height={260}
          footer={<Footnote />}
        >
          <EChart option={monthlyOpt} height={260} />
        </ChartCard>
        <ChartCard title={t("outlet.dnaTitle")} subtitle={t("outlet.dnaSubtitle")} isEmpty={!dna.length} height={260}>
          <EChart option={radarOpt} height={260} />
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dna.map((d) => (
              <Badge key={d.group} tone={d.index >= 1.15 ? "primary" : d.index <= 0.85 ? "medium" : "neutral"}>
                {d.group}: {fmtRatio(d.index)} {d.label ? `· ${d.label}` : ""}
              </Badge>
            ))}
          </div>
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title={t("outlet.sharesTitle")} subtitle={t("outlet.sharesSubtitle")} actions={<KindBadge kind="historical" />} isEmpty={!groups.length} height={220}>
          <EChart option={sharesOpt} height={Math.max(200, groups.length * 44)} />
        </ChartCard>
        <Card>
          <CardHeader title={t("outlet.risksTitle")} actions={risks.length ? <Badge tone="high">{risks.length}</Badge> : undefined} />
          <CardBody>
            {risks.length ? (
              <ul className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
                {risks.map((r, i) => {
                  const Icon = RISK_ICON[r.kind] ?? AlertTriangle;
                  return (
                    <li key={`${r.sku_id}-${i}`} className="flex gap-3 rounded-lg border border-line p-2.5">
                      <span
                        className={cn(
                          "mt-0.5 rounded-md p-1.5",
                          r.kind === "do_not_sell" ? "bg-risk-high-soft text-risk-high" : r.kind === "verify" ? "bg-risk-medium-soft text-risk-medium" : "bg-ink/[0.05] text-ink-soft",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-ink">
                          {r.sku_name || (r.kind === "new_outlet" ? t("common.newOutlet") : r.sku_id || "—")}
                          <Badge tone={r.kind === "do_not_sell" ? "high" : r.kind === "verify" ? "medium" : "neutral"}>
                            {r.kind === "do_not_sell" ? t("status.do_not_sell") : r.kind === "verify" ? t("status.verify") : r.kind === "new_outlet" ? t("common.newOutlet") : r.kind === "irregular" ? t("outlet.irregular") : r.kind}
                          </Badge>
                        </div>
                        <div className="mt-0.5 text-[12.5px] text-ink-muted">{r.message}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title={t("outlet.noRisks")} compact />
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title={t("outlet.matrixTitle")}
          subtitle={t("outlet.matrixSubtitle")}
          actions={
            <>
              <KindBadge kind="historical" />
              <KindBadge kind="forecast" />
            </>
          }
        />
        <CardBody>{products.length ? <ProductMatrix products={products} outletId={o.outlet_id} /> : <EmptyState compact />}</CardBody>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={t("outlet.recsTitle")} subtitle={t("outlet.recsSubtitle")} actions={<KindBadge kind="forecast" />} />
          <div className="mt-3">
            <RecommendationList items={recs} showOutlet={false} />
          </div>
        </Card>
        <Card>
          <CardHeader title={t("outlet.similarTitle")} />
          <CardBody className="pt-2">
            {similar.length ? (
              <ul className="divide-y divide-line">
                {similar.map((s) => (
                  <li key={s.outlet_id}>
                    <Link to={`/outlets/${encodeURIComponent(s.outlet_id)}`} className="flex items-center gap-3 py-2 hover:bg-canvas">
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium text-ink">{s.outlet_id}</div>
                        <div className="truncate text-[12px] text-ink-muted">
                          {s.type} · {s.district}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[12.5px] tabular-nums text-ink">{fmtMoneyCompact(s.amount_month)}</div>
                        <div className="text-[11.5px] text-ink-faint">{fmtNumber(s.n_skus)} SKU</div>
                      </div>
                      <div className="w-14">
                        <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(1, s.similarity)) * 100}%` }} />
                        </div>
                        <div className="mt-0.5 text-right text-[11px] tabular-nums text-ink-muted">{fmtPct(s.similarity, 0)}</div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact />
            )}
          </CardBody>
        </Card>
      </div>
      <Footnote />
    </div>
  );
}

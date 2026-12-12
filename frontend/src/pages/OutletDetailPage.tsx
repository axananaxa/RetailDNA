import { useEffect, useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { Activity, AlertTriangle, Ban, Dna, FlaskConical, Layers, PackageCheck, PackageSearch, PlusCircle, ShieldCheck, SlidersHorizontal, Sparkle, TrendingUp, Users } from "lucide-react";
import { useOutlet } from "@/hooks/queries";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Callout } from "@/components/Callout";
import { useUrlParams } from "@/hooks/useUrlParams";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { EmptyState, ErrorState } from "@/components/States";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { MetricTrendCard } from "@/components/charts/MetricTrendCard";
import { BarList } from "@/components/BarList";
import { GroupIcon } from "@/components/GroupIcon";
import { groupColor } from "@/components/charts/theme";
import { ProductMatrix } from "@/features/outlets/ProductMatrix";
import { RecommendationList } from "@/features/recommendations/RecommendationList";
import { fmtCompact, fmtDate, fmtKg, fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtRatio, fmtUnits, fmtArea, fmtPcs } from "@/utils/format";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";
import { STORAGE } from "@/config/storage";
import type { DnaPoint, OutletGroupShare, OutletMonthly, OutletProduct, OutletRisk, Recommendation, SimilarOutlet } from "@/types/api";
import { dlDna, dlGroup, dlLocality, dlType } from "@/i18n/data";
import { ApiTextNote, HelpTip } from "@/components/HelpTip";

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-ink-muted">{label}</dt>
      <dd className="mt-0.5 truncate text-[14px] font-medium text-ink">{value}</dd>
    </div>
  );
}

type DnaTone = "above" | "below" | "typical";
const dnaTone = (d: DnaPoint): DnaTone => {
  const l = (d.label ?? "").toLowerCase();
  if (l.includes("выше")) return "above";
  if (l.includes("ниже")) return "below";
  return "typical";
};
const DNA_BAR: Record<DnaTone, string> = { above: "bg-primary", typical: "bg-primary/35", below: "bg-ink-faint/60" };
const DNA_TEXT: Record<DnaTone, string> = { above: "text-primary-strong", typical: "text-ink-muted", below: "text-ink-soft" };

/** Horizontal DNA indicators: each group's index relative to similar outlets (marker at 1.0). */
function DnaIndicators({ dna }: { dna: DnaPoint[] }) {
  const t = useT();
  const max = Math.max(2, ...dna.map((d) => d.index ?? 0));
  const pos = (v: number) => `${Math.max(0, Math.min(1, v / max)) * 100}%`;
  const rows = [...dna].sort((a, b) => (b.index ?? 0) - (a.index ?? 0));
  return (
    <div>
      <ul className="space-y-4">
        {rows.map((d) => {
          const tone = dnaTone(d);
          return (
            <li key={d.group} className="flex items-center gap-3">
              <GroupIcon group={d.group} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-medium text-ink">{dlGroup(d.group)}</span>
                  <span className="shrink-0 text-[13px] tabular-nums">
                    <span className="font-semibold text-ink">{fmtRatio(d.index)}</span>
                    <span className={cn("ml-1.5 text-[12px]", DNA_TEXT[tone])}>{dlDna(d.label)}</span>
                  </span>
                </div>
                <div className="relative mt-1.5 h-2 rounded-full bg-ink/[0.06]">
                  <div className={cn("absolute inset-y-0 left-0 rounded-full transition-[width] duration-500", DNA_BAR[tone])} style={{ width: pos(d.index ?? 0) }} />
                  <span className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded bg-ink/70" style={{ left: pos(1) }} aria-hidden />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-[12px] text-ink-muted">
        <span className="h-3.5 w-0.5 rounded bg-ink/70" aria-hidden /> 1,0 — {t("outlet.dnaPeers")}
      </div>
    </div>
  );
}

const OUTLET_TABS = ["matrix", "recs", "trend", "risks", "similar"] as const;
type OutletTab = (typeof OUTLET_TABS)[number];

function TabCount({ n, danger }: { n: number; danger?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1.5 text-[11.5px] font-semibold tabular-nums",
        danger ? "bg-danger-soft text-danger-strong" : "bg-ink/[0.06] text-ink-soft",
      )}
    >
      {n}
    </span>
  );
}

/** Compact positive state instead of a large half-empty card. */
function NoRisks() {
  const t = useT();
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-success/20 bg-success-soft px-4 py-3 text-[13.5px] text-success-strong">
      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
      {t("outlet.noRisks")}
    </div>
  );
}

const RISK_ICON: Record<string, typeof Ban> = { do_not_sell: Ban, verify: PackageSearch, irregular: Activity, new_outlet: Sparkle };

export default function OutletDetailPage() {
  const { id = "" } = useParams();
  const t = useT();
  const { data, isLoading, error, refetch } = useOutlet(id);

  useEffect(() => {
    if (!data?.outlet?.outlet_id) return;
    try {
      localStorage.setItem(STORAGE.lastOutlet, data.outlet.outlet_id);
    } catch {
      /* ignore */
    }
  }, [data?.outlet?.outlet_id]);

  const monthly = arr<OutletMonthly>(data?.monthly);
  const dna = arr<DnaPoint>(data?.dna);
  const groups = arr<OutletGroupShare>(data?.groups);
  const products = arr<OutletProduct>(data?.products);
  const recs = arr<Recommendation>(data?.recommendations);
  const similar = arr<SimilarOutlet>(data?.similar);
  const risks = arr<OutletRisk>(data?.risks);

  const trendMetrics = useMemo(
    () => [
      { key: "amount", label: t("overview.metricAmount"), values: monthly.map((m) => m.amount_kzt), format: fmtMoney, axisFormat: (v: number) => fmtCompact(v), unit: "₸" },
      { key: "units", label: t("overview.metricUnits"), values: monthly.map((m) => m.units), format: (v: number) => fmtUnits(v), axisFormat: (v: number) => fmtCompact(v), unit: t("common.unitsShort") },
    ],
    [monthly, t],
  );

  const { get, set } = useUrlParams();
  const tabParam = get("tab") as OutletTab;
  const tab: OutletTab = OUTLET_TABS.includes(tabParam) ? tabParam : "matrix";
  const setTab = (v: OutletTab) => set({ tab: v === "matrix" ? null : v });
  const riskCounts = useMemo(() => {
    const c = { do_not_sell: 0, verify: 0, other: 0 };
    risks.forEach((r) => (r.kind === "do_not_sell" ? c.do_not_sell++ : r.kind === "verify" ? c.verify++ : c.other++));
    return c;
  }, [risks]);

  if (isLoading) return <PageSkeleton />;
  if (error || !data?.outlet) {
    return (
      <>
        <PageHeader title={`${t("outlet.titlePrefix")} ${id}`} back={{ to: "/outlets", label: t("nav.outlets") }} />
        <Card>
          <ErrorState error={error ?? new Error(t("common.notFound"))} onRetry={() => refetch()} />
        </Card>
      </>
    );
  }
  const o = data.outlet;
  const kind = monthly.some((m) => m.kind === "forecast") ? "forecast" : "historical";

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        back={{ to: "/outlets", label: t("nav.outlets") }}
        title={`${t("outlet.titlePrefix")} ${o.outlet_id}`}
        subtitle={`${dlType(o.type)} · ${dlLocality(o.locality)}${o.district ? `, ${o.district}` : ""}`}
        badges={
          <>
            {o.is_key_account && (
              <span className="inline-flex items-center gap-0.5">
                <Badge tone="slate">{t("common.keyAccount")}</Badge>
                <HelpTip term="ka" />
              </span>
            )}
            {o.is_new && <Badge tone="primary">{t("common.newOutlet")}</Badge>}
            {o.top_group && (
              <Badge tone="outline">
                <GroupIcon group={o.top_group} size="sm" className="-ml-1" />
                {dlGroup(o.top_group)}
              </Badge>
            )}
          </>
        }
        actions={
          <>
            <Link to={`/forecast?outlet_id=${encodeURIComponent(o.outlet_id)}`} className={buttonClass("secondary")}>
              <FlaskConical className="h-4 w-4" aria-hidden /> {t("outlet.openForecast")}
            </Link>
            <Link to={`/simulator?outlet_id=${encodeURIComponent(o.outlet_id)}`} className={buttonClass("primary")}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden /> {t("outlet.openSimulator")}
            </Link>
          </>
        }
      />

      <Card>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 px-5 py-5 sm:grid-cols-3 sm:px-6 lg:grid-cols-5">
          <Fact label={t("common.district")} value={o.district || "—"} />
          <Fact label={t("common.locality")} value={o.locality ? dlLocality(o.locality) : "—"} />
          <Fact label={t("outlet.area")} value={fmtArea(o.area_m2)} />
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
          <Fact label={t("outlet.monthsActive")} value={fmtNumber(o.months_active)} />
          <Fact label={t("outlet.firstShipment")} value={fmtDate(o.first_shipment)} />
          <Fact label={t("outlet.orderInterval")} value={o.order_interval_days != null ? `${fmtNumber(o.order_interval_days, 0)} ${t("outlet.days")}` : "—"} />
        </dl>
      </Card>

      {/* Summary: what the outlet takes now, its potential, what to place and what to watch */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          tone="primary"
          icon={<PackageCheck className="h-4 w-4" />}
          kind="historical"
          label={<span className="inline-flex items-center gap-1">{t("outlet.sumAssortment")} <HelpTip term="sku" /></span>}
          value={o.n_skus}
          format={(n) => (products.length ? `${fmtNumber(n)} / ${fmtNumber(products.length)} SKU` : `${fmtNumber(n)} SKU`)}
          sub={`${fmtMoneyCompact(o.amount_month)} · ${fmtPcs(o.units_month)} · ${fmtKg(o.kg_month)} ${t("common.perMonth")}`}
        />
        <KpiCard
          tone="forecast"
          kind="forecast"
          icon={<TrendingUp className="h-4 w-4" />}
          label={t("outlet.kpiPotential")}
          value={o.potential_amount}
          format={fmtMoneyCompact}
          sub={t("outlet.kpiPotentialSub", { n: fmtNumber(o.n_opportunities) })}
        />
        <KpiCard
          tone="success"
          kind="forecast"
          icon={<PlusCircle className="h-4 w-4" />}
          label={t("outlet.sumRecs")}
          value={recs.length}
          format={(n) => fmtNumber(n)}
          sub={recs.length ? t("outlet.sumRecsSub", { low: fmtNumber(recs.filter((r) => r.risk === "low").length) }) : t("outlet.noRecs")}
        />
        <KpiCard
          tone={risks.length ? "danger" : "success"}
          icon={risks.length ? <AlertTriangle className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
          label={t("outlet.risksTitle")}
          value={risks.length}
          format={(n) => fmtNumber(n)}
          sub={
            risks.length
              ? t("outlet.sumRisksSub", { dns: fmtNumber(riskCounts.do_not_sell), verify: fmtNumber(riskCounts.verify), other: fmtNumber(riskCounts.other) })
              : t("outlet.noRisks")
          }
        />
      </div>

      {risks.length > 0 && (
        <Callout
          tone="warning"
          title={t("outlet.risksAlert", { n: fmtNumber(risks.length) })}
          actions={
            <Button size="sm" variant="secondary" onClick={() => setTab("risks")}>
              {t("outlet.showRisks")}
            </Button>
          }
        >
          {risks
            .slice(0, 2)
            .map((r) => `${r.sku_name || r.sku_id || t("common.newOutlet")}: ${r.message}`)
            .join(" · ")}
        </Callout>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("outlet.dnaTitle")} subtitle={t("outlet.dnaSubtitle")} icon={<Dna className="h-4 w-4" />} />
          <CardBody>{dna.length ? <DnaIndicators dna={dna} /> : <EmptyState compact />}</CardBody>
        </Card>
        <Card>
          <CardHeader title={t("outlet.sharesTitle")} subtitle={t("outlet.sharesSubtitle")} icon={<Layers className="h-4 w-4" />} actions={<KindBadge kind="historical" />} />
          <CardBody>
            {groups.length ? (
              <BarList
                markerLabel={t("outlet.peers")}
                items={groups.map((g, i) => ({
                  key: g.group,
                  label: dlGroup(g.group),
                  icon: <GroupIcon group={g.group} />,
                  value: g.share,
                  marker: g.peer_share,
                  color: groupColor(g.group, i),
                  display: fmtPct(g.share, 0),
                  sub: `${t("outlet.peers")}: ${fmtPct(g.peer_share, 0)} · ${fmtMoneyCompact(g.amount_kzt)}`,
                }))}
              />
            ) : (
              <EmptyState compact />
            )}
          </CardBody>
        </Card>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as OutletTab)}>
        <TabsList variant="underline" className="grid grid-cols-2 gap-x-2 sm:grid-cols-3 lg:flex">
          <TabsTrigger value="matrix">{t("outlet.tabMatrix")}</TabsTrigger>
          <TabsTrigger value="recs">
            {t("outlet.tabRecs")} <TabCount n={recs.length} />
          </TabsTrigger>
          <TabsTrigger value="trend">{t("outlet.tabTrend")}</TabsTrigger>
          <TabsTrigger value="risks">
            {t("outlet.tabRisks")} <TabCount n={risks.length} danger={risks.length > 0} />
          </TabsTrigger>
          <TabsTrigger value="similar">
            {t("outlet.tabSimilar")} <TabCount n={similar.length} />
          </TabsTrigger>
        </TabsList>
        <TabsContent value="matrix">
        <Card>
          <CardHeader
            title={t("outlet.matrixTitle")}
            subtitle={t("outlet.matrixSubtitle", { n: fmtNumber(products.length) })}
            actions={
              <>
                <KindBadge kind="historical" />
                <KindBadge kind="forecast" />
              </>
            }
          />
          <CardBody>{products.length ? <ProductMatrix products={products} outletId={o.outlet_id} /> : <EmptyState compact />}</CardBody>
        </Card>
        </TabsContent>
        <TabsContent value="recs">
        <Card className="overflow-hidden">
          <CardHeader title={t("outlet.recsTitle")} subtitle={t("outlet.recsSubtitle")} actions={<KindBadge kind="forecast" />} />
          <div className="mt-4">
            <RecommendationList items={recs} showOutlet={false} />
          </div>
        </Card>
        </TabsContent>
        <TabsContent value="trend">
        <MetricTrendCard
          title={t("outlet.monthlyTitle")}
          months={monthly.map((m) => m.month)}
          metrics={trendMetrics}
          kind={kind}
          height={260}
          footer={<Footnote />}
        />
        </TabsContent>
        <TabsContent value="risks">
          <Card>
            <CardHeader title={t("outlet.risksTitle")} icon={<AlertTriangle className="h-4 w-4" />} actions={<ApiTextNote />} />
            <CardBody>
            {risks.length ? (
              <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {risks.map((r, i) => {
                  const Icon = RISK_ICON[r.kind] ?? AlertTriangle;
                  const tone = r.kind === "do_not_sell" ? "danger" : r.kind === "verify" ? "warning" : "neutral";
                  return (
                    <li key={`${r.sku_id}-${i}`} className="flex gap-3 rounded-lg border border-line p-3">
                      <span
                        className={cn(
                          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                          tone === "danger" ? "bg-danger-soft text-danger" : tone === "warning" ? "bg-warning-soft text-warning-strong" : "bg-subtle text-ink-muted",
                        )}
                        aria-hidden
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-medium text-ink">
                          {r.sku_name || (r.kind === "new_outlet" ? t("common.newOutlet") : r.sku_id || "—")}
                          <Badge tone={tone}>
                            {r.kind === "do_not_sell"
                              ? t("status.do_not_sell")
                              : r.kind === "verify"
                                ? t("status.verify")
                                : r.kind === "new_outlet"
                                  ? t("common.newOutlet")
                                  : r.kind === "irregular"
                                    ? t("outlet.irregular")
                                    : r.kind}
                          </Badge>
                        </div>
                        <div className="mt-0.5 text-[13px] text-ink-muted">{r.message}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <NoRisks />
            )}
            </CardBody>
          </Card>
        </TabsContent>
        <TabsContent value="similar">
        <Card>
          <CardHeader title={t("outlet.similarTitle")} icon={<Users className="h-4 w-4" />} />
          <CardBody className="pt-4">
            {similar.length ? (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
                {similar.map((s) => (
                  <li key={s.outlet_id}>
                    <Link
                      to={`/outlets/${encodeURIComponent(s.outlet_id)}`}
                      className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 transition-colors hover:border-line-strong hover:bg-subtle"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium text-ink">{s.outlet_id}</div>
                        <div className="truncate text-[12px] text-ink-muted">
                          {dlType(s.type)} · {s.district}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[13px] tabular-nums text-ink">{fmtMoneyCompact(s.amount_month)}</div>
                        <div className="text-[12px] text-ink-muted">{fmtNumber(s.n_skus)} SKU</div>
                      </div>
                      <div className="w-16">
                        <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(1, s.similarity)) * 100}%` }} />
                        </div>
                        <div className="mt-1 text-right text-[11.5px] tabular-nums text-ink-muted">
                          {t("common.similarity")} {fmtPct(s.similarity, 0)}
                        </div>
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
        </TabsContent>
      </Tabs>
      <Footnote />
    </div>
  );
}

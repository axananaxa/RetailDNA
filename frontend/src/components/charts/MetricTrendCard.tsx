import { useMemo, useState, type ReactNode } from "react";
import type { Kind } from "@/types/api";
import { Card, CardBody, CardHeader } from "../ui/card";
import { Segmented } from "../ui/segmented";
import { KindBadge } from "../KindBadge";
import { ChartSkeleton, EmptyState, ErrorState } from "../States";
import { EChart } from "./EChart";
import { trendOption } from "./builders";
import { ChartExpand } from "./ChartExpand";
import { cn } from "@/utils/cn";

export interface TrendMetric {
  key: string;
  label: string;
  values: (number | null)[];
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  /** Unit shown above the value axis, e.g. "₸" or "шт". */
  unit?: string;
}

/**
 * Monthly time series with a metric switch (₸ / шт / кг …). Amber line = actual shipments.
 * Value axis starts at 0. Handles loading / error / empty states.
 */
export function MetricTrendCard({
  title,
  subtitle,
  months,
  metrics,
  kind = "historical",
  loading,
  error,
  onRetry,
  height = 280,
  footer,
  className,
  extraActions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  months: string[];
  metrics: TrendMetric[];
  kind?: Kind;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  height?: number;
  footer?: ReactNode;
  className?: string;
  extraActions?: ReactNode;
}) {
  const [key, setKey] = useState(metrics[0]?.key ?? "");
  const m = metrics.find((x) => x.key === key) ?? metrics[0];
  const option = useMemo(
    () => (m ? trendOption(months, m.values, { name: m.label, format: m.format, axisFormat: m.axisFormat, unit: m.unit }) : null),
    [months, m],
  );
  const empty = !months.length || !m;
  const switcher =
    metrics.length > 1 ? (
      <Segmented
        ariaLabel={typeof title === "string" ? title : "metric"}
        options={metrics.map((x) => ({ value: x.key, label: x.label }))}
        value={m?.key ?? ""}
        onChange={setKey}
      />
    ) : null;
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            {switcher}
            {extraActions}
            <KindBadge kind={kind} />
            {!loading && !error && !empty && (
              <ChartExpand
                title={title}
                subtitle={[typeof subtitle === "string" ? subtitle : null, m?.unit ? `${m.label}, ${m.unit}` : m?.label].filter(Boolean).join(" · ")}
                option={option}
                toolbar={
                  <>
                    {switcher}
                    <KindBadge kind={kind} />
                  </>
                }
                note={footer}
              />
            )}
          </>
        }
      />
      <CardBody className="flex-1">
        {loading ? (
          <ChartSkeleton height={height} />
        ) : error ? (
          <ErrorState error={error} onRetry={onRetry} compact />
        ) : empty || !option ? (
          <EmptyState compact />
        ) : (
          <EChart option={option} height={height} ariaLabel={`${typeof title === "string" ? title : ""}: ${m.label}`} />
        )}
        {footer && <div className="mt-4">{footer}</div>}
      </CardBody>
    </Card>
  );
}

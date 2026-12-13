import ReactEChartsCore from "echarts-for-react/lib/core";
import type { EChartsOption } from "echarts";
import { memo, useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { echarts } from "./echarts";
import { FONT } from "./theme";
import { useI18n } from "@/i18n";
import { EmptyState } from "../States";

/** True if at least one series has at least one finite number (null/undefined/NaN = missing, not zero). */
function hasNumbers(option: EChartsOption): boolean {
  const series = (Array.isArray(option.series) ? option.series : option.series ? [option.series] : []) as { data?: unknown[] }[];
  if (!series.length) return true; // charts without series data (e.g. custom/graphic) are left as is
  const finite = (v: unknown): boolean =>
    typeof v === "number"
      ? Number.isFinite(v)
      : Array.isArray(v)
        ? v.some(finite)
        : v && typeof v === "object" && "value" in (v as object)
          ? finite((v as { value: unknown }).value)
          : false;
  return series.some((s) => Array.isArray(s.data) && s.data.some(finite));
}

export interface EChartProps {
  option: EChartsOption;
  height?: number | string;
  className?: string;
  onEvents?: Record<string, (params: unknown) => void>;
  ariaLabel?: string;
}

/** Thin wrapper around echarts-for-react with tree-shaken echarts core and shared defaults. Resizes with its container. */
export const EChart = memo(function EChart({ option, height = 280, className, onEvents, ariaLabel }: EChartProps) {
  const reduce = useReducedMotion();
  // Axis/tooltip formatters read the current locale: remount the chart when the language changes.
  const { lang } = useI18n();
  const merged = useMemo<EChartsOption>(
    () => ({
      textStyle: { fontFamily: FONT },
      animation: !reduce,
      animationDuration: 450,
      animationEasing: "cubicOut",
      animationDurationUpdate: 400,
      animationEasingUpdate: "cubicOut",
      ...option,
    }),
    [option, reduce],
  );
  // All values missing → an explicit "no data" state instead of an empty axis (and an ECharts layout error).
  if (!hasNumbers(option)) return <div className={className} style={{ minHeight: typeof height === "number" ? Math.min(height, 160) : undefined }}><EmptyState compact /></div>;
  return (
    <div role="img" aria-label={ariaLabel} className={className}>
      <ReactEChartsCore
        key={lang}
        echarts={echarts}
        option={merged}
        notMerge
        lazyUpdate
        autoResize
        style={{ height, width: "100%" }}
        opts={{ renderer: "svg" }}
        onEvents={onEvents}
      />
    </div>
  );
});

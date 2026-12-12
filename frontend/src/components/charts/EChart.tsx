import ReactEChartsCore from "echarts-for-react/lib/core";
import type { EChartsOption } from "echarts";
import { memo, useMemo } from "react";
import { useReducedMotion } from "framer-motion";
import { echarts } from "./echarts";
import { FONT } from "./theme";
import { useI18n } from "@/i18n";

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

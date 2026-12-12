import ReactEChartsCore from "echarts-for-react/lib/core";
import type { EChartsOption } from "echarts";
import { memo } from "react";
import { echarts } from "./echarts";
import { FONT } from "./theme";

export interface EChartProps {
  option: EChartsOption;
  height?: number | string;
  className?: string;
  onEvents?: Record<string, (params: unknown) => void>;
  ariaLabel?: string;
}

/** Thin wrapper around echarts-for-react with tree-shaken echarts core and shared defaults. */
export const EChart = memo(function EChart({ option, height = 280, className, onEvents, ariaLabel }: EChartProps) {
  const merged: EChartsOption = {
    textStyle: { fontFamily: FONT },
    animationDuration: 700,
    animationEasing: "cubicOut",
    animationDurationUpdate: 450,
    ...option,
  };
  return (
    <div role="img" aria-label={ariaLabel} className={className}>
      <ReactEChartsCore
        echarts={echarts}
        option={merged}
        notMerge
        lazyUpdate
        style={{ height, width: "100%" }}
        opts={{ renderer: "svg" }}
        onEvents={onEvents}
      />
    </div>
  );
});

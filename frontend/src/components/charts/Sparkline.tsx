import { brand } from "@/config/brand";

/** Lightweight inline SVG sparkline (no echarts instance per table row). Baseline at 0 — no exaggerated swings. */
export function Sparkline({ data, width = 88, height = 24, color = brand.chart.history }: { data: number[]; width?: number; height?: number; color?: string }) {
  const values = data.filter((v) => Number.isFinite(v));
  if (values.length < 2) return <span className="text-ink-muted">—</span>;
  const max = Math.max(...values, 0) || 1;
  const step = width / (values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 2 - (v / max) * (height - 4)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${d} L${width},${height} L0,${height} Z`;
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible" aria-hidden>
      <path d={area} fill={color} opacity={0.12} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={2.25} fill={color} />
    </svg>
  );
}

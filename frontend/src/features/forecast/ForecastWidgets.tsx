import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { ForecastDriver } from "@/types/api";
import { useT } from "@/i18n";
import { fmtNumber, fmtPcs, fmtProb, fmtQty } from "@/utils/format";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";
import { dlDriver } from "@/i18n/data";

export interface IntervalMarker {
  value: number;
  label: string;
  /** Tailwind classes for the marker (fill) and its text. */
  dot: string;
  text: string;
  shape?: "diamond" | "line";
}

/**
 * ONE forecast value (average per month) with its real low–high interval from the API,
 * plus optional reference markers (validation fact, current level) on the same 0-based scale.
 */
export function IntervalBar({
  low,
  point,
  high,
  scaleMax,
  markers = [],
  unit = "",
}: {
  low: number;
  point: number;
  high: number;
  scaleMax?: number;
  markers?: IntervalMarker[];
  unit?: string;
}) {
  const hasBand = Number.isFinite(low) && Number.isFinite(high);
  const max = Math.max(scaleMax ?? 0, hasBand ? high : 0, Number.isFinite(point) ? point : 0, ...markers.map((m) => m.value).filter(Number.isFinite)) * 1.1 || 1;
  const pos = (v: number) => `${Math.max(0, Math.min(1, v / max)) * 100}%`;
  return (
    <div>
      <div className="relative mt-6 h-2.5 rounded-full bg-ink/[0.06]" role="img" aria-label={`${fmtQty(point)} ${unit}, ${fmtQty(low)} – ${fmtQty(high)}`}>
        {hasBand && <motion.div
          className="absolute inset-y-0 rounded-full bg-forecast/25"
          initial={false}
          animate={{ left: pos(low), width: `calc(${pos(high)} - ${pos(low)})` }}
          transition={{ type: "tween", duration: 0.2, ease: "easeOut" }}
        />}
        {markers.map((m) =>
          m.shape === "line" ? (
            <span key={m.label} className={cn("absolute -top-1.5 h-[22px] w-0.5 -translate-x-1/2 rounded", m.dot)} style={{ left: pos(m.value) }} aria-hidden />
          ) : (
            <span key={m.label} className={cn("absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-white", m.dot)} style={{ left: pos(m.value) }} aria-hidden />
          ),
        )}
        <motion.div
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-forecast shadow-raised"
          initial={false}
          animate={{ left: pos(point) }}
          transition={{ type: "tween", duration: 0.2, ease: "easeOut" }}
        />
        <motion.span
          className="absolute -top-6 -translate-x-1/2 whitespace-nowrap text-[12px] font-semibold tabular-nums text-forecast-strong"
          initial={false}
          animate={{ left: pos(point) }}
          transition={{ type: "tween", duration: 0.2, ease: "easeOut" }}
        >
          {fmtQty(point)}
        </motion.span>
      </div>
      <div className="mt-2 flex justify-between text-[12px] tabular-nums text-ink-muted">
        <span>0</span>
        <span>{fmtQty(max)} {unit}</span>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-ink-soft">
        {hasBand && (
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-5 rounded-full bg-forecast/25" aria-hidden />
            {fmtQty(low)} – {fmtQty(high)} {unit}
          </li>
        )}
        {markers.map((m) => (
          <li key={m.label} className="inline-flex items-center gap-1.5">
            <span className={cn(m.shape === "line" ? "h-3.5 w-0.5 rounded" : "h-2.5 w-2.5 rotate-45", m.dot)} aria-hidden />
            <span className={m.text}>{m.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Packs sold in 2 months vs the 1-pack threshold. */
export function PackGauge({ packs, minPack }: { packs: number; minPack: number }) {
  const t = useT();
  const max = Math.max(2, Math.ceil(packs * 1.25));
  const ok = packs >= 1;
  const pct = Math.min(1, packs / max);
  const threshold = 1 / max;
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className={cn("text-[26px] font-bold tabular-nums leading-8", ok ? "text-ink" : "text-warning-strong")}>{fmtNumber(packs, 1)}</span>
        <span className="text-[12.5px] text-ink-muted">{t("forecast.packsPer2m")}</span>
      </div>
      <div className="relative mt-3 h-3 overflow-visible rounded-full bg-ink/[0.06]">
        <motion.div
          className={cn("absolute inset-y-0 left-0 rounded-full", ok ? "bg-success" : "bg-warning")}
          initial={{ width: 0 }}
          animate={{ width: `${pct * 100}%` }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        />
        <div className="absolute -top-1 bottom-[-4px] w-[2px] rounded bg-ink/80" style={{ left: `${threshold * 100}%` }} aria-hidden />
        <span
          className={cn("absolute top-4 whitespace-nowrap text-[11.5px] text-ink-muted", threshold < 0.2 ? "-translate-x-1" : "-translate-x-1/2")}
          style={{ left: `${threshold * 100}%` }}
        >
          {t("forecast.onePack", { n: fmtPcs(minPack) })}
        </span>
      </div>
      <div className={cn("mt-6 text-[13px] font-medium", ok ? "text-success-strong" : "text-warning-strong")}>
        {ok ? t("forecast.packsOk") : t("forecast.packsBad")}
      </div>
    </div>
  );
}

/** Radial probability ring. */
export function ProbabilityRing({ p, size = 84 }: { p: number; size?: number }) {
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, p));
  const color = v >= 0.7 ? "rgb(var(--c-risk-low))" : v >= 0.45 ? "rgb(var(--c-risk-medium))" : "rgb(var(--c-risk-high))";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={fmtProb(v)}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--c-ink) / 0.07)" strokeWidth={7} />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={7}
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - v) }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="fill-ink text-[15px] font-semibold">
        {fmtProb(v)}
      </text>
    </svg>
  );
}

export function DriverList({ drivers }: { drivers: ForecastDriver[] }) {
  const list = arr<ForecastDriver>(drivers);
  if (!list.length) return null;
  return (
    <ul className="divide-y divide-line">
      {list.map((d, i) => {
        const Icon = d.effect === "up" ? ArrowUpRight : d.effect === "down" ? ArrowDownRight : Minus;
        return (
          <motion.li
            key={`${d.label}-${i}`}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.04 }}
            className="flex items-start gap-3 py-2.5"
          >
            <span
              className={cn(
                "mt-0.5 rounded-md p-1",
                d.effect === "up" ? "bg-success-soft text-success-strong" : d.effect === "down" ? "bg-danger-soft text-danger" : "bg-ink/[0.05] text-ink-muted",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] leading-5 text-ink">{d.text || dlDriver(d.label)}</span>
              {d.text && d.label && <span className="block text-[12px] text-ink-muted">{dlDriver(d.label)}</span>}
            </span>
            <span className="shrink-0 text-right text-[12.5px] font-medium tabular-nums text-ink-soft">{d.value}</span>
          </motion.li>
        );
      })}
    </ul>
  );
}

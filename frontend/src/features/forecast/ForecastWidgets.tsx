import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { ForecastDriver } from "@/types/api";
import { useT } from "@/i18n";
import { fmtNumber, fmtPct, fmtQty } from "@/utils/format";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";

/** Forecast point with a low–high interval on a shared scale. */
export function IntervalBar({ low, point, high, scaleMax }: { low: number; point: number; high: number; scaleMax?: number }) {
  const max = Math.max(scaleMax ?? 0, high, point) * 1.1 || 1;
  const pos = (v: number) => `${Math.max(0, Math.min(1, v / max)) * 100}%`;
  return (
    <div className="pt-5">
      <div className="relative h-2 rounded-full bg-ink/[0.06]">
        <motion.div
          className="absolute inset-y-0 rounded-full bg-primary/25"
          initial={false}
          animate={{ left: pos(low), width: `calc(${pos(high)} - ${pos(low)})` }}
          transition={{ type: "spring", stiffness: 200, damping: 26 }}
        />
        <motion.div
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-primary shadow"
          initial={false}
          animate={{ left: pos(point) }}
          transition={{ type: "spring", stiffness: 200, damping: 26 }}
        />
        <motion.span
          className="absolute -top-5 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold tabular-nums text-primary-strong"
          initial={false}
          animate={{ left: pos(point) }}
        >
          {fmtQty(point)}
        </motion.span>
      </div>
      <div className="mt-1.5 flex justify-between text-[11.5px] tabular-nums text-ink-muted">
        <span>0</span>
        <span>
          {fmtQty(low)} – {fmtQty(high)} шт
        </span>
        <span>{fmtQty(max)}</span>
      </div>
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
        <span className={cn("text-[26px] font-semibold tabular-nums leading-8", ok ? "text-ink" : "text-risk-medium")}>{fmtNumber(packs, 1)}</span>
        <span className="text-[12.5px] text-ink-muted">упак. / 2 мес.</span>
      </div>
      <div className="relative mt-3 h-3 overflow-visible rounded-full bg-ink/[0.06]">
        <motion.div
          className={cn("absolute inset-y-0 left-0 rounded-full", ok ? "bg-primary" : "bg-risk-medium")}
          initial={{ width: 0 }}
          animate={{ width: `${pct * 100}%` }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        />
        <div className="absolute -top-1 bottom-[-4px] w-[2px] rounded bg-ink" style={{ left: `${threshold * 100}%` }} />
        <span className="absolute top-4 -translate-x-1/2 whitespace-nowrap text-[10.5px] text-ink-muted" style={{ left: `${threshold * 100}%` }}>
          1 упак. = {fmtNumber(minPack)} шт
        </span>
      </div>
      <div className={cn("mt-6 text-[12.5px] font-medium", ok ? "text-primary-strong" : "text-risk-medium")}>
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
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={fmtPct(v, 0)}>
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
        {fmtPct(v, 0)}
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
            className="flex items-start gap-3 py-2"
          >
            <span
              className={cn(
                "mt-0.5 rounded-md p-1",
                d.effect === "up" ? "bg-primary-soft text-primary" : d.effect === "down" ? "bg-risk-high-soft text-risk-high" : "bg-ink/[0.05] text-ink-muted",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] text-ink">{d.text || d.label}</span>
              {d.text && d.label && <span className="block text-[11.5px] text-ink-muted">{d.label}</span>}
            </span>
            <span className="shrink-0 text-right text-[12.5px] font-medium tabular-nums text-ink-soft">{d.value}</span>
          </motion.li>
        );
      })}
    </ul>
  );
}

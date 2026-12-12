import { FlaskConical, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

type Tone = "info" | "warning" | "scenario" | "neutral";

const TONES: Record<Tone, { box: string; icon: string; Icon: LucideIcon }> = {
  info: { box: "border-forecast/20 bg-forecast-soft/70", icon: "text-forecast-strong", Icon: Info },
  warning: { box: "border-warning/25 bg-warning-soft", icon: "text-warning-strong", Icon: TriangleAlert },
  scenario: { box: "border-scenario/20 bg-scenario-soft", icon: "text-scenario", Icon: FlaskConical },
  neutral: { box: "border-line bg-subtle", icon: "text-ink-muted", Icon: Info },
};

/** Inline explanatory note (methodology, disclaimers). Calm, not alarming. */
export function Callout({
  title,
  children,
  tone = "neutral",
  icon,
  actions,
  className,
}: {
  title?: ReactNode;
  children?: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  const s = TONES[tone];
  return (
    <div className={cn("flex gap-3 rounded-lg border px-4 py-3", s.box, className)}>
      <span className={cn("mt-0.5 shrink-0", s.icon)} aria-hidden>
        {icon ?? <s.Icon className="h-4 w-4" />}
      </span>
      <div className="min-w-0 flex-1 text-[13px] leading-5 text-ink-soft">
        {title && <div className="mb-0.5 font-semibold text-ink">{title}</div>}
        {children}
      </div>
      {actions && <div className="shrink-0 self-center">{actions}</div>}
    </div>
  );
}

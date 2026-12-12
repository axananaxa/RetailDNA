import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/utils/cn";

export type BadgeTone =
  | "neutral"
  | "slate"
  | "primary"
  | "forecast"
  | "success"
  | "warning"
  | "danger"
  | "scenario"
  | "historical"
  | "outline"
  // legacy aliases
  | "secondary"
  | "low"
  | "medium"
  | "high";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-ink/[0.05] text-ink-soft",
  slate: "bg-ink/[0.06] text-ink-soft ring-1 ring-inset ring-ink/[0.06]",
  primary: "bg-primary-soft text-primary-strong",
  forecast: "bg-forecast-soft text-forecast-strong",
  success: "bg-success-soft text-success-strong",
  warning: "bg-warning-soft text-warning-strong ring-1 ring-inset ring-warning/20",
  danger: "bg-danger-soft text-danger-strong",
  scenario: "bg-scenario-soft text-scenario",
  historical: "bg-historical-soft text-historical",
  outline: "bg-surface text-ink-soft ring-1 ring-inset ring-line-strong",
  secondary: "bg-forecast-soft text-forecast-strong",
  low: "bg-success-soft text-success-strong",
  medium: "bg-warning-soft text-warning-strong ring-1 ring-inset ring-warning/20",
  high: "bg-danger-soft text-danger-strong",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge({ tone = "neutral", dot, className, children, ...props }, ref) {
  return (
    <span
      ref={ref}
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-[12px] font-medium leading-none",
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
});

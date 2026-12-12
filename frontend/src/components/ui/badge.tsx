import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/utils/cn";

export type BadgeTone = "neutral" | "primary" | "secondary" | "scenario" | "historical" | "low" | "medium" | "high" | "outline";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-ink/[0.05] text-ink-soft",
  primary: "bg-primary-soft text-primary-strong",
  secondary: "bg-secondary-soft text-secondary",
  scenario: "bg-scenario-soft text-scenario",
  historical: "bg-historical-soft text-historical",
  low: "bg-risk-low-soft text-risk-low",
  medium: "bg-risk-medium-soft text-risk-medium",
  high: "bg-risk-high-soft text-risk-high",
  outline: "border border-line-strong text-ink-soft bg-surface",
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
        "inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] font-medium leading-none",
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
});

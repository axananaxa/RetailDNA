import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-line bg-surface shadow-card", className)} {...props} />;
}

export function CardHeader({
  title,
  subtitle,
  actions,
  icon,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-4 pt-4 sm:px-6 sm:pt-5", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && <span className="mt-px flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-subtle text-ink-muted ring-1 ring-inset ring-line">{icon}</span>}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-6 text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[13px] leading-[18px] text-ink-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-4 pb-4 pt-3 sm:px-6 sm:pb-6 sm:pt-4", className)} {...props} />;
}

/** Thin footer strip inside a card (links, notes). */
export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[13px] sm:px-6", className)} {...props} />;
}

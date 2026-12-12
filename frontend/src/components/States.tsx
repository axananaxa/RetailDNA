import { AlertTriangle, Inbox, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/i18n";
import { ApiError } from "@/services/api";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { cn } from "@/utils/cn";

export function EmptyState({
  title,
  text,
  action,
  className,
  compact,
  icon,
}: {
  title?: ReactNode;
  text?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
  icon?: ReactNode;
}) {
  const t = useT();
  return (
    <div className={cn("flex flex-col items-center justify-center px-4 text-center", compact ? "py-8" : "py-14", className)}>
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-subtle text-ink-faint ring-1 ring-inset ring-line">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden />}
      </div>
      <div className="text-[14px] font-medium text-ink">{title ?? t("common.empty")}</div>
      {text && <div className="mt-1 max-w-md text-[13px] leading-5 text-ink-muted">{text}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className, compact }: { error: unknown; onRetry?: () => void; className?: string; compact?: boolean }) {
  const t = useT();
  const message = error instanceof ApiError ? error.message : error instanceof Error ? error.message : t("common.error");
  const status = error instanceof ApiError ? error.status : undefined;
  return (
    <div role="alert" className={cn("flex flex-col items-center justify-center px-4 text-center", compact ? "py-8" : "py-14", className)}>
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-danger-soft text-danger">
        <AlertTriangle className="h-5 w-5" aria-hidden />
      </div>
      <div className="text-[14px] font-medium text-ink">{status === 404 ? t("common.notFound") : t("common.error")}</div>
      <div className="mt-1 max-w-md text-[13px] leading-5 text-ink-muted">{message}</div>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          <RotateCw className="h-3.5 w-3.5" aria-hidden />
          {t("common.retry")}
        </Button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 8, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-line" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex h-12 items-center gap-4 px-5">
          {Array.from({ length: cols }).map((__, j) => (
            <Skeleton key={j} className="h-3.5" style={{ width: `${j === 0 ? 16 : 100 / cols - 4}%` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ChartSkeleton({ height = 260 }: { height?: number }) {
  return (
    <div className="relative" style={{ height }} aria-busy="true">
      <div className="absolute inset-0 flex flex-col justify-between py-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-px w-full bg-line" />
        ))}
      </div>
      <Skeleton className="absolute inset-x-0 bottom-0 h-2/3 rounded-lg opacity-70" />
    </div>
  );
}

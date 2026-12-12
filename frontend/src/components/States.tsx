import { AlertTriangle, Inbox, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/i18n";
import { ApiError } from "@/services/api";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { cn } from "@/utils/cn";

export function EmptyState({ title, text, action, className, compact }: { title?: ReactNode; text?: ReactNode; action?: ReactNode; className?: string; compact?: boolean }) {
  const t = useT();
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "py-6" : "py-12", className)}>
      <div className="mb-2 rounded-full bg-ink/[0.05] p-2.5 text-ink-faint">
        <Inbox className="h-5 w-5" />
      </div>
      <div className="text-[13.5px] font-medium text-ink">{title ?? t("common.empty")}</div>
      {text && <div className="mt-1 max-w-sm text-[12.5px] text-ink-muted">{text}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className, compact }: { error: unknown; onRetry?: () => void; className?: string; compact?: boolean }) {
  const t = useT();
  const message =
    error instanceof ApiError ? error.message : error instanceof Error ? error.message : t("common.error");
  const status = error instanceof ApiError ? error.status : undefined;
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "py-6" : "py-12", className)}>
      <div className="mb-2 rounded-full bg-risk-high-soft p-2.5 text-risk-high">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <div className="text-[13.5px] font-medium text-ink">{status === 404 ? t("common.notFound") : t("common.error")}</div>
      <div className="mt-1 max-w-md text-[12.5px] text-ink-muted">{message}</div>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          <RotateCw className="h-3.5 w-3.5" />
          {t("common.retry")}
        </Button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 8, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-line">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-3 py-3">
          {Array.from({ length: cols }).map((__, j) => (
            <Skeleton key={j} className="h-3.5" style={{ width: `${j === 0 ? 14 : 100 / cols - 4}%` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ChartSkeleton({ height = 260 }: { height?: number }) {
  return (
    <div className="flex items-end gap-2 px-2" style={{ height }}>
      {Array.from({ length: 12 }).map((_, i) => (
        <Skeleton key={i} className="flex-1" style={{ height: `${30 + ((i * 37) % 60)}%` }} />
      ))}
    </div>
  );
}

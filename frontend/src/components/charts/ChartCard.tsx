import type { ReactNode } from "react";
import { Card, CardBody, CardHeader } from "../ui/card";
import { ChartSkeleton, EmptyState, ErrorState } from "../States";
import { cn } from "@/utils/cn";

export function ChartCard({
  title,
  subtitle,
  actions,
  loading,
  error,
  onRetry,
  isEmpty,
  height = 260,
  children,
  footer,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  isEmpty?: boolean;
  height?: number;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader title={title} subtitle={subtitle} actions={actions} />
      <CardBody className="flex-1">
        {loading ? (
          <ChartSkeleton height={height} />
        ) : error ? (
          <ErrorState error={error} onRetry={onRetry} compact />
        ) : isEmpty ? (
          <EmptyState compact />
        ) : (
          children
        )}
        {footer && <div className="mt-4">{footer}</div>}
      </CardBody>
    </Card>
  );
}

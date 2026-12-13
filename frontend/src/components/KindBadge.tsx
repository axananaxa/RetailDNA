import { History, TrendingUp, FlaskConical } from "lucide-react";
import type { Kind } from "@/types/api";
import { useT } from "@/i18n";
import { Badge, type BadgeTone } from "./ui/badge";
import { Tooltip } from "./ui/tooltip";
import { cn } from "@/utils/cn";

const meta: Record<Kind, { tone: BadgeTone; Icon: typeof History }> = {
  historical: { tone: "historical", Icon: History },
  forecast: { tone: "forecast", Icon: TrendingUp },
  scenario: { tone: "scenario", Icon: FlaskConical },
};

/** Provenance marker: historical (fact) / forecast / scenario — used wherever numbers appear. */
export function KindBadge({ kind, className, withHint = true }: { kind: Kind | string | null | undefined; className?: string; withHint?: boolean }) {
  const t = useT();
  const k: Kind = kind === "forecast" || kind === "scenario" ? kind : "historical";
  const { tone, Icon } = meta[k];
  const badge = (
    <Badge tone={tone} className={cn("h-5 gap-1 px-1.5 text-[11px]", className)} tabIndex={withHint ? 0 : undefined}>
      <Icon className="h-3 w-3" aria-hidden />
      {t(`kind.${k}`)}
    </Badge>
  );
  return withHint ? <Tooltip content={t(`kind.${k}Hint`)}>{badge}</Tooltip> : badge;
}

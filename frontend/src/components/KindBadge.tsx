import { History, Sparkles, FlaskConical } from "lucide-react";
import type { Kind } from "@/types/api";
import { useT } from "@/i18n";
import { Badge } from "./ui/badge";
import { Tooltip } from "./ui/tooltip";
import { cn } from "@/utils/cn";

const meta: Record<Kind, { tone: "historical" | "primary" | "scenario"; Icon: typeof History }> = {
  historical: { tone: "historical", Icon: History },
  forecast: { tone: "primary", Icon: Sparkles },
  scenario: { tone: "scenario", Icon: FlaskConical },
};

/** Provenance marker: historical (fact) / forecast / scenario — used wherever numbers appear. */
export function KindBadge({ kind, className, withHint = true }: { kind: Kind | string | null | undefined; className?: string; withHint?: boolean }) {
  const t = useT();
  const k: Kind = kind === "forecast" || kind === "scenario" ? kind : "historical";
  const { tone, Icon } = meta[k];
  const badge = (
    <Badge tone={tone} className={cn("uppercase tracking-wide text-[10px]", className)}>
      <Icon className="h-3 w-3" />
      {t(`kind.${k}`)}
    </Badge>
  );
  return withHint ? <Tooltip content={t(`kind.${k}Hint`)}>{badge}</Tooltip> : badge;
}

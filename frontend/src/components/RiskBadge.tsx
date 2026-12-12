import { ShieldCheck, TriangleAlert, OctagonAlert } from "lucide-react";
import type { Risk } from "@/types/api";
import { useT } from "@/i18n";
import { Badge } from "./ui/badge";

const ICON = { low: ShieldCheck, medium: TriangleAlert, high: OctagonAlert } as const;
const TONE = { low: "success", medium: "warning", high: "danger" } as const;

/** Risk level — icon + text, never color alone. */
export function RiskBadge({ risk, className }: { risk: Risk | string | null | undefined; className?: string }) {
  const t = useT();
  if (risk !== "low" && risk !== "medium" && risk !== "high") {
    return <span className="text-ink-muted">—</span>;
  }
  const Icon = ICON[risk];
  return (
    <Badge tone={TONE[risk]} className={className}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {t(`risk.${risk}`)}
    </Badge>
  );
}

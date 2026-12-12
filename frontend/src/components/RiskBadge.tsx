import type { Risk } from "@/types/api";
import { useT } from "@/i18n";
import { Badge } from "./ui/badge";

export function RiskBadge({ risk, className }: { risk: Risk | string | null | undefined; className?: string }) {
  const t = useT();
  if (risk !== "low" && risk !== "medium" && risk !== "high") {
    return <span className="text-ink-faint">—</span>;
  }
  return (
    <Badge tone={risk} dot className={className}>
      {t(`risk.${risk}`)}
    </Badge>
  );
}

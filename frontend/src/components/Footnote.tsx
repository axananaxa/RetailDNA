import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/i18n";
import { cn } from "@/utils/cn";

/** Persistent provenance footnote: shipments to outlet are not shelf sales. */
export function Footnote({ children, className }: { children?: ReactNode; className?: string }) {
  const t = useT();
  return (
    <p className={cn("flex items-start gap-1.5 text-[12px] leading-[18px] text-ink-muted", className)}>
      <Info className="mt-px h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden />
      <span>{children ?? t("common.shipmentsFootnote")}</span>
    </p>
  );
}

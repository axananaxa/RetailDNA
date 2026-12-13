import { FileText, FlaskConical } from "lucide-react";
import { useT } from "@/i18n";
import type { CommercialBlock } from "@/types/commercial";
import { ApiTextNote } from "@/components/HelpTip";
import { Badge } from "@/components/ui/badge";
import { KindBadge } from "@/components/KindBadge";
import { arr } from "@/utils/data";

/** Status of a commercial block as the contract requires it to be labelled. */
export function BlockStatus<T>({ block }: { block: CommercialBlock<T> }) {
  const t = useT();
  const st = block.status;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <KindBadge kind={block.provenance} />
      {st === "report_only" ? (
        <Badge tone="warning" className="h-5">
          <FlaskConical className="h-3 w-3" aria-hidden /> {t("com.reportOnly")}
        </Badge>
      ) : st === "pending" ? (
        <Badge tone="neutral" className="h-5">{t("com.pending")}</Badge>
      ) : st === "accepted" ? (
        <Badge tone="success" className="h-5">{t("com.accepted")}</Badge>
      ) : null}
    </span>
  );
}

/** Method notes, explicit assumptions (always shown next to scenario numbers) and the source artifact. */
export function BlockNotes<T>({ block, compact }: { block: CommercialBlock<T>; compact?: boolean }) {
  const t = useT();
  const notes = arr<string>(block.notes_ru);
  const assumptions = arr<string>(block.assumptions_ru);
  if (!notes.length && !assumptions.length && !block.source) return null;
  return (
    <div className="space-y-2 border-t border-line pt-3 text-[12px] leading-[17px] text-ink-muted" data-block-notes>
      {assumptions.length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-2 font-medium text-ink-soft">
            {t("com.assumptions")} <ApiTextNote />
          </div>
          <ul className="list-disc space-y-0.5 pl-4">
            {assumptions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      {notes.length > 0 && !compact && (
        <details>
          <summary className="cursor-pointer select-none font-medium text-ink-soft">{t("com.method")}</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {notes.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </details>
      )}
      {block.source && (
        <div className="flex items-center gap-1">
          <FileText className="h-3 w-3" aria-hidden /> {t("com.source")}: <code className="text-[11.5px]">{block.source}</code>
        </div>
      )}
    </div>
  );
}

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "@/i18n";
import { fmtNumber } from "@/utils/format";
import { Button } from "./ui/button";

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  sizes = [25, 50, 100],
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  onPageSize?: (s: number) => void;
  sizes?: number[];
}) {
  const t = useT();
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[12.5px] text-ink-muted">
      <div className="tabular-nums">
        {fmtNumber(from)}–{fmtNumber(to)} {t("common.of")} {fmtNumber(total)}
      </div>
      <div className="flex items-center gap-3">
        {onPageSize && (
          <label className="flex items-center gap-1.5">
            <select
              className="h-7 rounded-md border border-line-strong bg-surface px-1.5 text-[12.5px] text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
              value={pageSize}
              onChange={(e) => onPageSize(Number(e.target.value))}
            >
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <span>{t("common.perPage")}</span>
          </label>
        )}
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t("common.prev")}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[72px] text-center tabular-nums">
            {page} / {pages}
          </span>
          <Button size="icon" variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t("common.next")}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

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
    <nav
      aria-label={t("common.pagination")}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-5 py-3 text-[13px] text-ink-muted"
    >
      <div className="tabular-nums">
        <span className="font-medium text-ink">
          {fmtNumber(from)}–{fmtNumber(to)}
        </span>{" "}
        {t("common.of")} {fmtNumber(total)}
      </div>
      <div className="flex items-center gap-4">
        {onPageSize && (
          <label className="flex items-center gap-2">
            <span className="hidden sm:inline">{t("common.perPage")}</span>
            <select
              className="h-8 rounded-md border border-line-strong bg-surface px-2 text-[13px] text-ink hover:border-ink-faint focus:border-primary-hover focus:outline-none focus:ring-[3px] focus:ring-primary/20"
              value={pageSize}
              onChange={(e) => onPageSize(Number(e.target.value))}
              aria-label={t("common.perPage")}
            >
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex items-center gap-1">
          <Button size="icon-sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t("common.prev")}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[64px] text-center tabular-nums text-ink-soft">
            {page} / {pages}
          </span>
          <Button size="icon-sm" variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t("common.next")}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </nav>
  );
}

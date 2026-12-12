import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Loader2, Search, Store, X } from "lucide-react";
import { api } from "@/services/api";
import { useDebounce } from "@/hooks/useDebounce";
import { useT } from "@/i18n";
import { fmtMoneyCompact } from "@/utils/format";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/utils/cn";
import type { OutletRow } from "@/types/api";
import { dlType } from "@/i18n/data";

/**
 * Searchable outlet picker backed by GET /api/outlets?search=…
 * Used for the global search (navigates) and in pickers (controlled value).
 */
export function OutletCombobox({
  value,
  onSelect,
  placeholder,
  className,
  inputClassName,
  autoFocus,
  clearOnSelect,
  ariaLabel,
}: {
  value?: string;
  onSelect: (outlet: Pick<OutletRow, "outlet_id"> & Partial<OutletRow>) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
  clearOnSelect?: boolean;
  ariaLabel?: string;
}) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState(value ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const q = useDebounce(text.trim(), 200);

  useEffect(() => {
    if (value !== undefined) setText(value);
  }, [value]);

  const { data, isFetching, isError, isPlaceholderData } = useQuery({
    queryKey: ["outlet-search", q],
    queryFn: ({ signal }) => api.outlets({ search: q, page_size: 8, sort: "amount_month", order: "desc" }, signal),
    enabled: open && q.length > 0,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
  const items = q.length > 0 ? (data?.items ?? []) : [];
  // Results are "current" only when they were fetched for exactly what the user typed.
  const resultsCurrent = q.length > 0 && q === text.trim() && !isPlaceholderData && !isFetching;
  // Enter pressed before current results arrived: resolve it once they do (never pick a stale option).
  const pendingEnter = useRef(false);

  useEffect(() => setActive(0), [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const choose = (o: Pick<OutletRow, "outlet_id"> & Partial<OutletRow>) => {
    onSelect(o);
    setOpen(false);
    setText(clearOnSelect ? "" : o.outlet_id);
  };

  useEffect(() => {
    if (!pendingEnter.current || !resultsCurrent) return;
    pendingEnter.current = false;
    const exact = items.find((o) => o.outlet_id.toLowerCase() === text.trim().toLowerCase());
    const pick = exact ?? items[0];
    if (pick) choose(pick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultsCurrent, items]);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, Math.max(items.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!resultsCurrent) {
        pendingEnter.current = true;
        setOpen(true);
        return;
      }
      const exact = items.find((o) => o.outlet_id.toLowerCase() === text.trim().toLowerCase());
      const pick = exact ?? items[active];
      if (pick) choose(pick);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={boxRef} className={cn("relative", className)}>
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-ink-faint" aria-hidden />
        <input
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-label={ariaLabel ?? placeholder ?? t("common.typeToSearch")}
          autoFocus={autoFocus}
          value={text}
          placeholder={placeholder ?? t("common.typeToSearch")}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          className={cn(
            "h-9 w-full rounded-md border border-line-strong bg-surface pl-9 pr-8 text-[14px] text-ink placeholder:text-ink-muted transition-colors hover:border-ink-faint focus:border-primary-hover focus:bg-surface focus:outline-none focus:ring-[3px] focus:ring-primary/20",
            inputClassName,
          )}
        />
        {isFetching ? (
          <Loader2 className="absolute right-2.5 h-4 w-4 animate-spin text-ink-faint" />
        ) : text ? (
          <button
            type="button"
            aria-label={t("common.clear")}
            className="absolute right-2 rounded p-0.5 text-ink-muted hover:text-ink"
            onClick={() => {
              setText("");
              setOpen(false);
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      {open && q.length > 0 && (
        <div
          id={`${id}-list`}
          role="listbox"
          className="absolute z-50 mt-1.5 max-h-80 w-full min-w-[min(320px,90vw)] overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-pop"
        >
          {isError ? (
            <div className="px-3 py-2.5 text-[13px] text-danger-strong">{t("common.apiUnavailable")}</div>
          ) : items.length === 0 ? (
            <div className="px-3 py-2.5 text-[12.5px] text-ink-muted">{isFetching ? t("common.loading") : t("common.noResults")}</div>
          ) : (
            items.map((o, i) => (
              <button
                key={o.outlet_id}
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px]",
                  i === active ? "bg-primary-subtle" : "hover:bg-subtle",
                )}
              >
                <Store className="h-4 w-4 shrink-0 text-ink-faint" />
                <span className="font-medium text-ink">{o.outlet_id}</span>
                <span className="min-w-0 flex-1 truncate text-ink-muted">
                  {dlType(o.type)} · {o.locality || o.district}
                </span>
                {o.is_key_account && <Badge tone="slate">KA</Badge>}
                <span className="shrink-0 tabular-nums text-[12px] text-ink-muted">{fmtMoneyCompact(o.amount_month)}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

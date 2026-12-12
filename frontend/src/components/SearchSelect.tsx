import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { useT } from "@/i18n";
import { cn } from "@/utils/cn";

export interface SearchOption {
  value: string;
  label: string;
  hint?: string;
  group?: string;
  disabled?: boolean;
  prefix?: ReactNode;
}

/** Local searchable select (static option list), grouped, keyboard navigable. */
export function SearchSelect({
  options,
  value,
  onChange,
  placeholder,
  className,
  loading,
  ariaLabel,
}: {
  options: SearchOption[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  loading?: boolean;
  ariaLabel?: string;
}) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => `${o.label} ${o.value} ${o.hint ?? ""} ${o.group ?? ""}`.toLowerCase().includes(s)) : options;
  }, [options, q]);

  useEffect(() => setActive(0), [q, open]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
    else setQ("");
  }, [open]);

  const pick = (o: SearchOption) => {
    if (o.disabled) return;
    onChange(o.value);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = filtered[active];
      if (o) pick(o);
    } else if (e.key === "Escape") setOpen(false);
  };

  let lastGroup: string | undefined;
  return (
    <div ref={boxRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-full items-center gap-2 rounded-md border border-line-strong bg-surface px-3 text-left text-[14px] transition-colors hover:border-ink-faint focus:border-primary-hover focus:outline-none focus:ring-[3px] focus:ring-primary/20"
      >
        {selected?.prefix}
        <span className={cn("min-w-0 flex-1 truncate", selected ? "text-ink" : "text-ink-muted")}>
          {selected ? selected.label : loading ? t("common.loading") : placeholder}
        </span>
        {selected?.hint && <span className="hidden shrink-0 text-[12px] text-ink-muted sm:inline">{selected.hint}</span>}
        <ChevronDown className="h-4 w-4 shrink-0 text-ink-faint" />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-full min-w-[min(300px,90vw)] rounded-lg border border-line bg-surface shadow-pop">
          <div className="relative border-b border-line p-1.5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKey}
              placeholder={t("common.search")}
              aria-controls={`${id}-list`}
              className="h-8 w-full rounded-md bg-subtle pl-7 pr-7 text-[13px] text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            {q && (
              <button type="button" onClick={() => setQ("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink" aria-label={t("common.clear")}>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div id={`${id}-list`} role="listbox" className="max-h-72 overflow-y-auto p-1">
            {filtered.length === 0 && <div className="px-3 py-2 text-[12.5px] text-ink-muted">{t("common.noResults")}</div>}
            {filtered.map((o, i) => {
              const header = o.group && o.group !== lastGroup ? o.group : null;
              lastGroup = o.group;
              return (
                <div key={o.value}>
                  {header && <div className="px-2.5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wide text-ink-muted">{header}</div>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={o.value === value}
                    aria-disabled={o.disabled}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(o)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px]",
                      i === active && !o.disabled && "bg-primary-subtle",
                      o.value === value && "font-medium text-primary-strong",
                      o.disabled ? "cursor-not-allowed text-ink-muted" : "text-ink",
                    )}
                  >
                    {o.prefix}
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {o.hint && <span className="shrink-0 text-[11.5px] text-ink-muted">{o.hint}</span>}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

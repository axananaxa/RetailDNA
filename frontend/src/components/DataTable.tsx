import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { Table, TBody, TD, TH, THead, TR } from "./ui/table";
import { EmptyState, TableSkeleton } from "./States";
import { cn } from "@/utils/cn";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  /** Field name sent to the server / used for client sort. Omit to disable sorting. */
  sortKey?: string;
  align?: "left" | "right" | "center";
  className?: string;
  headerClassName?: string;
  hideBelow?: "sm" | "md" | "lg" | "xl" | "2xl";
}

export interface SortState {
  sort: string;
  order: "asc" | "desc";
}

const hideCls = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
  xl: "hidden xl:table-cell",
  "2xl": "hidden 2xl:table-cell",
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  sort,
  onSort,
  onRowClick,
  rowLabel,
  empty,
  skeletonRows = 10,
  dense,
  fetching,
  maxHeight,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, i: number) => string;
  loading?: boolean;
  sort?: SortState;
  onSort?: (s: SortState) => void;
  onRowClick?: (row: T) => void;
  /** Accessible name for a clickable row (screen readers / keyboard). */
  rowLabel?: (row: T) => string;
  empty?: ReactNode;
  skeletonRows?: number;
  dense?: boolean;
  fetching?: boolean;
  /** Enables an inner scroll area with a sticky header. */
  maxHeight?: number;
}) {
  if (loading) return <TableSkeleton rows={skeletonRows} cols={Math.min(columns.length, 7)} />;
  if (!rows.length) return <>{empty ?? <EmptyState />}</>;

  const toggle = (key: string) => {
    if (!onSort) return;
    if (sort?.sort === key) onSort({ sort: key, order: sort.order === "desc" ? "asc" : "desc" });
    else onSort({ sort: key, order: "desc" });
  };
  const onKey = (e: KeyboardEvent<HTMLTableRowElement>, r: T) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onRowClick?.(r);
    }
  };

  return (
    <div className={cn("transition-opacity duration-200", fetching && "opacity-60")} aria-busy={fetching || undefined}>
      <Table maxHeight={maxHeight}>
        <THead>
          <tr>
            {columns.map((c) => {
              const active = !!c.sortKey && sort?.sort === c.sortKey;
              const sortable = !!c.sortKey && !!onSort;
              return (
                <TH
                  key={c.key}
                  className={cn(
                    c.align === "right" && "text-right",
                    c.align === "center" && "text-center",
                    c.hideBelow && hideCls[c.hideBelow],
                    c.headerClassName,
                  )}
                  aria-sort={active ? (sort?.order === "asc" ? "ascending" : "descending") : undefined}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => toggle(c.sortKey!)}
                      className={cn(
                        "-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:text-ink",
                        active && "text-ink",
                        c.align === "right" && "flex-row-reverse",
                      )}
                    >
                      {c.header}
                      {active ? (
                        sort?.order === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5 text-primary-hover" aria-hidden />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5 text-primary-hover" aria-hidden />
                        )
                      ) : (
                        <ChevronsUpDown className="h-3.5 w-3.5 opacity-40" aria-hidden />
                      )}
                    </button>
                  ) : (
                    c.header
                  )}
                </TH>
              );
            })}
          </tr>
        </THead>
        <TBody>
          {rows.map((r, i) => (
            <TR
              key={rowKey(r, i)}
              className={cn(onRowClick && "cursor-pointer focus-visible:bg-primary-subtle focus-visible:outline-none")}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              onKeyDown={onRowClick ? (e) => onKey(e, r) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              aria-label={onRowClick && rowLabel ? rowLabel(r) : undefined}
            >
              {columns.map((c) => (
                <TD
                  key={c.key}
                  className={cn(
                    dense && "h-11",
                    c.align === "right" && "text-right tabular-nums",
                    c.align === "center" && "text-center",
                    c.hideBelow && hideCls[c.hideBelow],
                    c.className,
                  )}
                >
                  {c.cell(r, i)}
                </TD>
              ))}
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  );
}

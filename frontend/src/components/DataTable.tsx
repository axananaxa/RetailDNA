import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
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
  hideBelow?: "md" | "lg" | "xl" | "2xl";
}

export interface SortState {
  sort: string;
  order: "asc" | "desc";
}

const hideCls = { md: "hidden md:table-cell", lg: "hidden lg:table-cell", xl: "hidden xl:table-cell", "2xl": "hidden 2xl:table-cell" };

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  sort,
  onSort,
  onRowClick,
  empty,
  skeletonRows = 10,
  dense,
  fetching,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, i: number) => string;
  loading?: boolean;
  sort?: SortState;
  onSort?: (s: SortState) => void;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  skeletonRows?: number;
  dense?: boolean;
  fetching?: boolean;
}) {
  if (loading) return <TableSkeleton rows={skeletonRows} cols={Math.min(columns.length, 7)} />;
  if (!rows.length) return <>{empty ?? <EmptyState />}</>;

  const toggle = (key: string) => {
    if (!onSort) return;
    if (sort?.sort === key) onSort({ sort: key, order: sort.order === "desc" ? "asc" : "desc" });
    else onSort({ sort: key, order: "desc" });
  };

  return (
    <div className={cn("transition-opacity", fetching && "opacity-60")}>
      <Table>
        <THead>
          <tr>
            {columns.map((c) => {
              const active = sort?.sort === c.sortKey;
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
                        "inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink",
                        active && "text-ink",
                        c.align === "right" && "flex-row-reverse",
                      )}
                    >
                      {c.header}
                      {active ? (
                        sort?.order === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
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
              className={cn(onRowClick && "cursor-pointer hover:bg-primary-soft/40")}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
            >
              {columns.map((c) => (
                <TD
                  key={c.key}
                  className={cn(
                    dense && "h-9",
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

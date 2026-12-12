import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

/**
 * Table primitives. The wrapper scrolls horizontally on narrow screens so the page itself never does.
 * `maxHeight` turns on a scroll area with a sticky header.
 */
export function Table({ className, maxHeight, ...props }: HTMLAttributes<HTMLTableElement> & { maxHeight?: number }) {
  return (
    <div className="w-full overflow-x-auto" style={maxHeight ? { maxHeight, overflowY: "auto" } : undefined}>
      <table className={cn("w-full border-collapse text-[13.5px]", className)} {...props} />
    </div>
  );
}
export const THead = ({ className, ...p }: HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className={cn("sticky top-0 z-[1] bg-subtle", className)} {...p} />
);
export const TBody = ({ className, ...p }: HTMLAttributes<HTMLTableSectionElement>) => <tbody className={cn(className)} {...p} />;
export const TR = ({ className, ...p }: HTMLAttributes<HTMLTableRowElement>) => (
  <tr className={cn("border-b border-line transition-colors duration-150 last:border-0 hover:bg-subtle", className)} {...p} />
);
export const TH = ({ className, ...p }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th
    className={cn("h-10 whitespace-nowrap border-b border-line px-4 text-left text-[12px] font-medium text-ink-muted first:pl-5 last:pr-5", className)}
    {...p}
  />
);
export const TD = ({ className, ...p }: TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn("h-12 px-4 align-middle text-ink first:pl-5 last:pr-5", className)} {...p} />
);

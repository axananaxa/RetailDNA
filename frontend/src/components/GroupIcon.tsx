import { Bean, Candy, CupSoda, Package, PawPrint, Popcorn, type LucideIcon } from "lucide-react";
import { groupColor } from "./charts/theme";
import { cn } from "@/utils/cn";

/** Compact category icons for the 5 product groups (no stock photos, no invented brands). */
const ICONS: Record<string, LucideIcon> = {
  "Импульс": Candy,
  "Шоколад плиточный": Bean,
  "Напитки и энергетики": CupSoda,
  "Снеки": Popcorn,
  "Корма для животных": PawPrint,
};

export function groupIcon(group: string | null | undefined): LucideIcon {
  return (group && ICONS[group]) || Package;
}

/** Small tinted tile with the group's icon. */
export function GroupIcon({ group, size = "md", className }: { group: string | null | undefined; size?: "sm" | "md"; className?: string }) {
  const Icon = groupIcon(group);
  const color = groupColor(group ?? "");
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-md", size === "sm" ? "h-5 w-5" : "h-8 w-8 rounded-lg", className)}
      style={{ background: `${color}1F`, color }}
      aria-hidden
    >
      <Icon className={size === "sm" ? "h-3 w-3" : "h-4 w-4"} />
    </span>
  );
}

/** Colored dot for dense places (legends, selects). */
export function GroupDot({ group, className }: { group: string; className?: string }) {
  return <span className={cn("inline-block h-2 w-2 shrink-0 rounded-sm", className)} style={{ background: groupColor(group) }} aria-hidden />;
}

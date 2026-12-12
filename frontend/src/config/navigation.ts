import {
  LayoutDashboard,
  Store,
  Package,
  FlaskConical,
  ListChecks,
  SlidersHorizontal,
  ShieldAlert,
  BrainCircuit,
  Users,
  ScanSearch,
  type LucideIcon,
} from "lucide-react";
import type { TKey } from "@/i18n";

export type NavSection = "analytics" | "planning" | "management";

export interface NavItem {
  to: string;
  label: TKey;
  icon: LucideIcon;
  section: NavSection;
  end?: boolean;
}

/** Sidebar navigation (10 destinations). "/dna" opens the last viewed outlet profile or an outlet picker. */
export const NAV: NavItem[] = [
  { to: "/", label: "nav.overview", icon: LayoutDashboard, section: "analytics", end: true },
  { to: "/outlets", label: "nav.outlets", icon: Store, section: "analytics", end: true },
  { to: "/dna", label: "nav.storeDna", icon: ScanSearch, section: "analytics" },
  { to: "/products", label: "nav.products", icon: Package, section: "analytics" },
  { to: "/forecast", label: "nav.forecast", icon: FlaskConical, section: "planning" },
  { to: "/recommendations", label: "nav.recommendations", icon: ListChecks, section: "planning" },
  { to: "/simulator", label: "nav.simulator", icon: SlidersHorizontal, section: "planning" },
  { to: "/risk", label: "nav.risk", icon: ShieldAlert, section: "planning" },
  { to: "/model", label: "nav.model", icon: BrainCircuit, section: "management" },
  { to: "/supervisors", label: "nav.supervisors", icon: Users, section: "management" },
];

export const SECTIONS: { id: NavSection; label: TKey }[] = [
  { id: "analytics", label: "nav.sectionMain" },
  { id: "planning", label: "nav.sectionAction" },
  { id: "management", label: "nav.sectionQuality" },
];

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.to === "/") return pathname === "/";
  if (item.to === "/dna") return pathname.startsWith("/dna") || /^\/outlets\/[^/]+/.test(pathname);
  if (item.end) return pathname === item.to;
  return pathname.startsWith(item.to);
}

/** Nav item matching the current path (for titles / breadcrumbs). */
export function navItemFor(pathname: string): NavItem | undefined {
  return NAV.find((n) => isActive(n, pathname));
}

/** Title for the top bar, by pathname. */
export function titleKeyFor(pathname: string): TKey {
  return navItemFor(pathname)?.label ?? "nav.overview";
}

export function sectionKeyFor(pathname: string): TKey | undefined {
  const item = navItemFor(pathname);
  return SECTIONS.find((s) => s.id === item?.section)?.label;
}

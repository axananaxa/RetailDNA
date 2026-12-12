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

export interface NavItem {
  to: string;
  label: TKey;
  icon: LucideIcon;
  section: "main" | "action" | "quality";
  end?: boolean;
}

/** Sidebar navigation (10 destinations). "/dna" opens the last viewed outlet profile or an outlet picker. */
export const NAV: NavItem[] = [
  { to: "/", label: "nav.overview", icon: LayoutDashboard, section: "main", end: true },
  { to: "/outlets", label: "nav.outlets", icon: Store, section: "main", end: true },
  { to: "/dna", label: "nav.storeDna", icon: ScanSearch, section: "main" },
  { to: "/products", label: "nav.products", icon: Package, section: "main" },
  { to: "/forecast", label: "nav.forecast", icon: FlaskConical, section: "action" },
  { to: "/recommendations", label: "nav.recommendations", icon: ListChecks, section: "action" },
  { to: "/simulator", label: "nav.simulator", icon: SlidersHorizontal, section: "action" },
  { to: "/risk", label: "nav.risk", icon: ShieldAlert, section: "quality" },
  { to: "/model", label: "nav.model", icon: BrainCircuit, section: "quality" },
  { to: "/supervisors", label: "nav.supervisors", icon: Users, section: "quality" },
];

export const SECTIONS: { id: NavItem["section"]; label: TKey }[] = [
  { id: "main", label: "nav.sectionMain" },
  { id: "action", label: "nav.sectionAction" },
  { id: "quality", label: "nav.sectionQuality" },
];

/** Title for the top bar, by pathname. */
export function titleKeyFor(pathname: string): TKey {
  if (pathname === "/") return "nav.overview";
  if (/^\/outlets\/[^/]+/.test(pathname)) return "nav.storeDna";
  const hit = NAV.filter((n) => n.to !== "/" && pathname.startsWith(n.to)).sort((a, b) => b.to.length - a.to.length)[0];
  return hit?.label ?? "nav.overview";
}

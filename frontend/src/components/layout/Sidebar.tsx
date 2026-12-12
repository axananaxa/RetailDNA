import { NavLink, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { NAV, SECTIONS, type NavItem } from "@/config/navigation";
import { brand } from "@/config/brand";
import { LANGS, useI18n } from "@/i18n";
import { Tooltip } from "../ui/tooltip";
import { cn } from "@/utils/cn";

function Logo({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="flex h-14 items-center gap-2.5 px-4">
      <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill={brand.colors.ink} />
        <path d="M11 7c0 6 10 6 10 12s-10 6-10 6M21 7c0 6-10 6-10 12" stroke={brand.colors.primary} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </svg>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[14px] font-bold tracking-[0.06em] text-ink">{brand.productName}</div>
          <div className="truncate text-[10.5px] text-ink-muted">{brand.company}</div>
        </div>
      )}
    </div>
  );
}

function isActive(item: NavItem, pathname: string) {
  if (item.to === "/") return pathname === "/";
  if (item.to === "/dna") return pathname.startsWith("/dna") || /^\/outlets\/[^/]+/.test(pathname);
  if (item.end) return pathname === item.to;
  return pathname.startsWith(item.to);
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { t, lang, setLang } = useI18n();
  const { pathname } = useLocation();
  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 64 : 236 }}
      transition={{ type: "spring", stiffness: 380, damping: 38 }}
      className="sticky top-0 z-30 flex h-screen shrink-0 flex-col overflow-hidden border-r border-line bg-surface"
    >
      <Logo collapsed={collapsed} />
      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-3" aria-label="Основная навигация">
        {SECTIONS.map((s) => (
          <div key={s.id} className="mt-3 first:mt-1">
            {!collapsed ? (
              <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-faint">{t(s.label)}</div>
            ) : (
              <div className="mx-2 mb-1.5 border-t border-line" />
            )}
            {NAV.filter((n) => n.section === s.id).map((item) => {
              const active = isActive(item, pathname);
              const Icon = item.icon;
              const link = (
                <NavLink
                  to={item.to}
                  className={cn(
                    "group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors",
                    active ? "bg-primary-soft text-primary-strong" : "text-ink-soft hover:bg-ink/[0.04] hover:text-ink",
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  {active && <motion.span layoutId="nav-indicator" className="absolute -left-2.5 top-1.5 h-6 w-[3px] rounded-r bg-primary" />}
                  <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-primary" : "text-ink-muted group-hover:text-ink")} />
                  {!collapsed && <span className="truncate">{t(item.label)}</span>}
                </NavLink>
              );
              return (
                <div key={item.to}>
                  {collapsed ? (
                    <Tooltip content={t(item.label)} side="right">
                      {link}
                    </Tooltip>
                  ) : (
                    link
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-line p-2.5">
        {!collapsed && (
          <div className="mb-2 flex items-center justify-between px-1.5">
            <span className="text-[11px] text-ink-faint">{t("nav.language")}</span>
            <div className="flex rounded-md bg-ink/[0.045] p-0.5">
              {LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[11px] font-medium",
                    lang === l.code ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink",
                  )}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={onToggle}
          className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] text-ink-muted hover:bg-ink/[0.04] hover:text-ink"
          aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
        >
          {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
          {!collapsed && <span>{t("nav.collapse")}</span>}
        </button>
      </div>
    </motion.aside>
  );
}

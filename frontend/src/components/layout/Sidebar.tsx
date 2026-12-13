import { NavLink, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { CalendarRange, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { NAV, SECTIONS, isActive } from "@/config/navigation";
import { useI18n } from "@/i18n";
import { useMeta } from "@/hooks/queries";
import { fmtDate } from "@/utils/format";
import { Tooltip } from "../ui/tooltip";
import { BrandMark, Wordmark } from "./BrandMark";
import { cn } from "@/utils/cn";
import { usePeriods } from "@/hooks/usePeriods";

export const SIDEBAR_W = { expanded: 248, collapsed: 72 };

/** Navigation list shared by the desktop sidebar and the mobile drawer. */
export function NavList({ collapsed = false, onNavigate, idPrefix = "nav" }: { collapsed?: boolean; onNavigate?: () => void; idPrefix?: string }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  return (
    <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4" aria-label={t("nav.menu")}>
      {SECTIONS.map((s) => (
        <div key={s.id} className="mt-5 first:mt-2">
          {!collapsed ? (
            <div className="eyebrow px-3 pb-2">{t(s.label)}</div>
          ) : (
            <div className="mx-3 mb-2 border-t border-line" aria-hidden />
          )}
          <ul className="space-y-0.5">
            {NAV.filter((n) => n.section === s.id).map((item) => {
              const active = isActive(item, pathname);
              const Icon = item.icon;
              const link = (
                <NavLink
                  to={item.to}
                  onClick={onNavigate}
                  className={cn(
                    "group relative flex h-10 items-center gap-3 rounded-lg px-3 text-[14px] font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary-hover",
                    collapsed && "justify-center px-0",
                    active ? "text-primary-strong" : "text-ink-soft hover:bg-subtle hover:text-ink",
                  )}
                  aria-current={active ? "page" : undefined}
                  aria-label={collapsed ? t(item.label) : undefined}
                >
                  {active && (
                    <motion.span
                      layoutId={`${idPrefix}-active`}
                      className="absolute inset-0 rounded-lg bg-primary-soft"
                      transition={{ type: "tween", duration: 0.2, ease: "easeOut" }}
                      aria-hidden
                    />
                  )}
                  <Icon
                    className={cn("relative h-[18px] w-[18px] shrink-0", active ? "text-primary-hover" : "text-ink-muted group-hover:text-ink-soft")}
                    strokeWidth={1.9}
                    aria-hidden
                  />
                  {!collapsed && <span className="relative truncate">{t(item.label)}</span>}
                </NavLink>
              );
              return <li key={item.to}>{collapsed ? <Tooltip content={t(item.label)} side="right">{link}</Tooltip> : link}</li>;
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Data period from /api/meta — shown only when the API answers. */
export function DataPeriod() {
  const { t } = useI18n();
  const meta = useMeta();
  const periods = usePeriods();
  if (!meta.data) return null;
  const m = meta.data;
  return (
    <div className="rounded-lg border border-line bg-subtle px-3 py-2.5 text-[12px] leading-[18px]">
      <div className="mb-1 flex items-center gap-1.5 font-medium text-ink-soft">
        <CalendarRange className="h-3.5 w-3.5 text-ink-faint" aria-hidden />
        {t("nav.dataPeriod")}
      </div>
      <div className="text-ink-muted">
        {t("nav.history")}: <span className="tabular-nums text-ink-soft">{fmtDate(m.history_start)} – {fmtDate(m.history_end)}</span>
      </div>
      <div className="text-ink-muted">
        {t("nav.forecastPeriod")}: <span className="text-forecast-strong">{periods.forecast}</span>
      </div>
    </div>
  );
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? SIDEBAR_W.collapsed : SIDEBAR_W.expanded }}
      transition={{ type: "tween", duration: 0.2, ease: "easeOut" }}
      className="sticky top-0 z-30 hidden h-screen shrink-0 flex-col overflow-hidden border-r border-line bg-surface md:flex"
    >
      <div className={cn("flex h-16 shrink-0 items-center gap-3 border-b border-line", collapsed ? "justify-center px-0" : "px-5")}>
        <BrandMark />
        {!collapsed && <Wordmark />}
      </div>
      <NavList collapsed={collapsed} />
      <div className="space-y-3 border-t border-line p-3">
        {!collapsed && <DataPeriod />}
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "flex h-9 w-full items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-ink-muted transition-colors hover:bg-subtle hover:text-ink",
            collapsed && "justify-center px-0",
          )}
          aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
          aria-expanded={!collapsed}
        >
          {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden /> : <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden />}
          {!collapsed && <span>{t("nav.collapse")}</span>}
        </button>
      </div>
    </motion.aside>
  );
}

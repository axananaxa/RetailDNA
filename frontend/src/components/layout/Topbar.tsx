import { useLocation, useNavigate } from "react-router-dom";
import { Database } from "lucide-react";
import { useT } from "@/i18n";
import { titleKeyFor } from "@/config/navigation";
import { useHealth } from "@/hooks/queries";
import { OutletCombobox } from "@/features/outlets/OutletCombobox";
import { Tooltip } from "../ui/tooltip";
import { cn } from "@/utils/cn";

export function Topbar() {
  const t = useT();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const health = useHealth();
  const ok = health.data?.status === "ok";
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-4 border-b border-line bg-surface/95 px-5 backdrop-blur supports-[backdrop-filter]:bg-surface/85 lg:px-7">
      <h2 className="min-w-0 truncate text-[15px] font-semibold text-ink">{t(titleKeyFor(pathname))}</h2>
      <div className="ml-auto flex items-center gap-3">
        <OutletCombobox
          className="w-[220px] xl:w-[300px]"
          inputClassName="h-8 bg-canvas"
          placeholder={t("topbar.searchPlaceholder")}
          clearOnSelect
          onSelect={(o) => navigate(`/outlets/${encodeURIComponent(o.outlet_id)}`)}
        />
        <Tooltip content={`${t("topbar.provenanceHint")} · ${ok ? t("topbar.apiOk") : t("topbar.apiDown")}`}>
          <div className="hidden h-8 items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 text-[12px] text-ink-soft md:flex">
            <span className={cn("h-1.5 w-1.5 rounded-full", health.isLoading ? "bg-ink-faint" : ok ? "bg-primary" : "bg-risk-high")} />
            <Database className="h-3.5 w-3.5 text-ink-faint" />
            <span className="whitespace-nowrap">{t("topbar.provenance")}</span>
          </div>
        </Tooltip>
      </div>
    </header>
  );
}

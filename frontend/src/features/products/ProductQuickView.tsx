import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, FlaskConical } from "lucide-react";
import { useT } from "@/i18n";
import { Modal } from "@/components/ui/dialog";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GroupIcon } from "@/components/GroupIcon";
import { KindBadge } from "@/components/KindBadge";
import { HelpTip } from "@/components/HelpTip";
import { dlCategory, dlGroup } from "@/i18n/data";

export interface QuickFact {
  label: string;
  value: ReactNode;
  kind?: "historical" | "forecast";
  help?: ReactNode;
}

/**
 * Quick product card (catalog, outlet product matrix). Shows only the facts the caller has from the API —
 * no extra request. Links: full product page and, when the outlet is known, the forecast for that pair.
 */
export function ProductQuickView({
  open,
  onOpenChange,
  skuId,
  name,
  group,
  category,
  categoryLabel,
  badges,
  facts,
  outletId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  skuId: string;
  name: string;
  group?: string;
  category?: string;
  categoryLabel?: string;
  badges?: ReactNode;
  facts: QuickFact[];
  outletId?: string;
}) {
  const t = useT();
  const enc = encodeURIComponent;
  const shown = facts.filter((f) => f.value !== null && f.value !== undefined && f.value !== "");
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      eyebrow={t("productQv.eyebrow")}
      title={name || skuId}
      description={
        <span>
          SKU <span className="font-medium text-ink-soft">{skuId}</span>
          {group ? ` · ${dlGroup(group)}` : ""}
          {outletId ? ` · ${t("common.outlet")} ${outletId}` : ""}
        </span>
      }
      leading={group ? <GroupIcon group={group} /> : undefined}
      footer={
        <div className="grid grid-cols-1 gap-2 sm:flex sm:justify-end">
          {outletId && (
            <Link to={`/forecast?outlet_id=${enc(outletId)}&sku_id=${enc(skuId)}`} className={buttonClass("secondary", "lg", "h-11 sm:h-10")}>
              <FlaskConical className="h-4 w-4" aria-hidden /> {t("recs.drawerForecast")}
            </Link>
          )}
          <Link to={`/products/${enc(skuId)}`} className={buttonClass("primary", "lg", "h-11 sm:h-10")}>
            {t("productQv.openPage")} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      }
    >
      {(category || badges) && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {badges}
          {category && (
            <Badge tone={category === "KA" ? "slate" : "neutral"} className="h-6">
              {t("common.category")} {category}
              {dlCategory(categoryLabel) ? ` · ${dlCategory(categoryLabel)}` : ""}
            </Badge>
          )}
        </div>
      )}
      <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {shown.map((f) => (
          <div key={f.label} className="rounded-lg border border-line p-3">
            <dt className="flex items-center gap-1 text-[12px] font-medium leading-4 text-ink-muted">
              <span className="min-w-0">{f.label}</span>
              {f.help}
            </dt>
            <dd className="mt-1 text-[15px] font-semibold tabular-nums text-ink">{f.value}</dd>
            {f.kind && (
              <dd className="mt-1">
                <KindBadge kind={f.kind} withHint={false} />
              </dd>
            )}
          </div>
        ))}
      </dl>
      <p className="mt-3 flex items-center gap-1 text-[12px] text-ink-muted">
        {t("common.shipmentsFootnote")} <HelpTip term="factForecast" />
      </p>
    </Modal>
  );
}

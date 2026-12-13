import { useMeta } from "./queries";
import { useI18n } from "@/i18n";
import { fmtMonth } from "@/utils/format";

/** "2026-11" + n months → "2027-01". */
function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Placement month and forecast period in the CURRENT language, derived from /api/meta.history_end
 * (placement = the month after history; forecast = the two months after placement, as in the case).
 * /api/meta also sends ready-made Russian strings (placement_month, forecast_period) — they are used
 * only as a fallback, so EN/KK sentences do not get Russian month names.
 */
export function usePeriods(): { placement: string; forecast: string; ready: boolean } {
  const meta = useMeta();
  const { lang } = useI18n();
  const end = meta.data?.history_end?.slice(0, 7);
  if (!end || !/^\d{4}-\d{2}$/.test(end)) {
    return {
      placement: meta.data?.placement_month?.toLowerCase() ?? "",
      forecast: meta.data?.forecast_period?.toLowerCase() ?? "",
      ready: !!meta.data,
    };
  }
  const p = addMonths(end, 1);
  const f1 = addMonths(end, 2);
  const f2 = addMonths(end, 3);
  const full = (ym: string) => fmtMonth(ym, "full"); // "Декабрь 2026" / "December 2026" / "Желтоқсан 2026"
  const month = (ym: string) => full(ym).split(" ")[0];
  const sameYear = f1.slice(0, 4) === f2.slice(0, 4);
  let placement = full(p);
  let forecast = sameYear ? `${month(f1)}–${month(f2)} ${f2.slice(0, 4)}` : `${full(f1)} – ${full(f2)}`;
  if (lang !== "en") {
    placement = placement.toLowerCase();
    forecast = forecast.toLowerCase();
  }
  return { placement, forecast, ready: true };
}

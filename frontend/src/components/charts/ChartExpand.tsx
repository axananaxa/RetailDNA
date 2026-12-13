import { useState, type ReactNode } from "react";
import type { EChartsOption } from "echarts";
import { Maximize2 } from "lucide-react";
import { useT } from "@/i18n";
import { Modal } from "../ui/dialog";
import { Button } from "../ui/button";
import { EChart } from "./EChart";

/**
 * "Expand" icon button that opens the SAME chart option in a large window.
 * The option object is shared with the card, so the selected metric/period and the data stay identical;
 * `toolbar` receives the same controls (they drive the same state). ECharts autoResize handles the new size.
 */
export function ChartExpand({
  title,
  subtitle,
  option,
  toolbar,
  note,
  ariaLabel,
}: {
  title: ReactNode;
  /** Units / period line under the title. */
  subtitle?: ReactNode;
  option: EChartsOption | null | undefined;
  toolbar?: ReactNode;
  note?: ReactNode;
  ariaLabel?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!option) return null;
  const label = typeof title === "string" ? `${t("chart.expand")}: ${title}` : t("chart.expand");
  return (
    <>
      <Button variant="tertiary" size="icon-sm" className="max-sm:h-11 max-sm:w-11" aria-label={label} title={t("chart.expand")} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Maximize2 className="h-4 w-4" aria-hidden />
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={title} description={subtitle} size="xl" eyebrow={t("chart.expanded")}>
        {toolbar && <div className="mb-4 flex flex-wrap items-center gap-2">{toolbar}</div>}
        {/* Mounted only while open → the chart is created at its final size (no resize glitch). */}
        {open && <EChart option={option} height="min(62vh, 560px)" ariaLabel={ariaLabel ?? (typeof title === "string" ? title : undefined)} />}
        {note && <div className="mt-3 text-[12.5px] leading-[18px] text-ink-muted">{note}</div>}
      </Modal>
    </>
  );
}

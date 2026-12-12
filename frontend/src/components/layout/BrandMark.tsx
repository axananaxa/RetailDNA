import { brand } from "@/config/brand";
import { useT } from "@/i18n";
import { cn } from "@/utils/cn";

/**
 * Original RetailDNA mark: a double helix whose strands end in network nodes —
 * the outlet's "DNA" read from a distribution network.
 */
export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  const ink = brand.colors.ink;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={cn("shrink-0", className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill={brand.colors.primary} />
      <g fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round">
        <path d="M11 7.5c0 4.25 10 4.25 10 8.5s-10 4.25-10 8.5" />
        <path d="M21 7.5c0 4.25-10 4.25-10 8.5s10 4.25 10 8.5" opacity="0.55" />
        <path d="M13.2 16h5.6" strokeWidth="1.8" opacity="0.8" />
      </g>
      <g fill={ink}>
        <circle cx="11" cy="7.5" r="1.9" />
        <circle cx="21" cy="24.5" r="1.9" />
        <circle cx="21" cy="7.5" r="1.4" opacity="0.6" />
        <circle cx="11" cy="24.5" r="1.4" opacity="0.6" />
      </g>
    </svg>
  );
}

export function Wordmark({ withSub = true }: { withSub?: boolean }) {
  const t = useT();
  return (
    <div className="min-w-0 leading-tight">
      <div className="truncate text-[16px] font-semibold tracking-[-0.01em] text-ink">
        {brand.wordmark.first}
        <span className="font-bold text-primary-strong">{brand.wordmark.second}</span>
      </div>
      {withSub && <div className="truncate text-[11.5px] text-ink-muted">{t("nav.brandSub")}</div>}
    </div>
  );
}

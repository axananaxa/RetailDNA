import * as Popover from "@radix-ui/react-popover";
import { CircleHelp, Languages } from "lucide-react";
import { useI18n, type TKey } from "@/i18n";
import { cn } from "@/utils/cn";

export type HelpTerm = "sku" | "logmae" | "wape" | "oof" | "baseline" | "minPack" | "pPack" | "expectedValue" | "interval" | "ka" | "factForecast" | "dns";

/**
 * Compact explanation of a technical term. Opens on click / tap / Enter (not hover-only),
 * so it works on touch screens and with the keyboard.
 */
export function HelpTip({ term, className }: { term: HelpTerm; className?: string }) {
  const { t } = useI18n();
  const title = t(`help.${term}Title` as TKey);
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={t("help.whatIs", { term: title })}
          className={cn(
            "relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full align-middle after:absolute after:-inset-3 after:content-[''] sm:after:-inset-1.5 text-ink-muted transition-colors duration-150 hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-hover",
            className,
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <CircleHelp className="h-3.5 w-3.5" aria-hidden />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 w-[min(300px,calc(100vw-24px))] rounded-lg border border-line bg-surface p-3.5 text-left shadow-pop focus:outline-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-[13px] font-semibold text-ink">{title}</div>
          <p className="mt-1 text-[12.5px] font-normal normal-case leading-[18px] tracking-normal text-ink-soft">{t(`help.${term}` as TKey)}</p>
          <Popover.Arrow className="fill-surface" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Marks free text that comes from the API/ML in Russian (reasons, explanations, messages).
 * Shown only in KK/EN so users know why this block is not translated.
 */
export function ApiTextNote({ className }: { className?: string }) {
  const { t, lang } = useI18n();
  if (lang === "ru") return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11.5px] font-normal text-ink-muted", className)}>
      <Languages className="h-3 w-3" aria-hidden />
      {t("common.apiTextRu")}
    </span>
  );
}

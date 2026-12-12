import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/i18n";
import { cn } from "@/utils/cn";

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  side = "right",
  className,
  hideHeader,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  side?: "right" | "left";
  className?: string;
  /** Visually hide the header (title stays available to screen readers). */
  hideHeader?: boolean;
}) {
  const t = useT();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 animate-overlay-in bg-ink/30" />
        <Dialog.Content
          className={cn(
            "fixed top-0 z-50 flex h-full w-[min(420px,92vw)] flex-col bg-surface shadow-pop focus:outline-none",
            side === "right" ? "right-0 animate-sheet-in-right border-l border-line" : "left-0 animate-sheet-in-left border-r border-line",
            className,
          )}
        >
          <div className={cn("flex items-start justify-between border-b border-line px-5 py-4", hideHeader && "sr-only")}>
            <div>
              <Dialog.Title className="text-[16px] font-semibold text-ink">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-0.5 text-[13px] text-ink-muted">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{typeof title === "string" ? title : ""}</Dialog.Description>
              )}
            </div>
            <Dialog.Close className="rounded-md p-1.5 text-ink-muted hover:bg-subtle hover:text-ink" aria-label={t("common.close")}>
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <div className={cn("flex-1 overflow-y-auto", !hideHeader && "px-5 py-4")}>{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

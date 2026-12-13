import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/i18n";
import { cn } from "@/utils/cn";

/**
 * V4.2 overlays built on Radix Dialog: focus trap, Escape, click-outside, scroll lock and focus return
 * to the element that opened them come from Radix. Enter/exit animations are CSS keyframes keyed on
 * `data-state` (Radix keeps the node mounted until the exit animation ends).
 *
 *  Drawer — right side panel on ≥640 px, bottom sheet on phones (safe-area aware).
 *  Modal  — centered window on ≥640 px, bottom sheet on phones.
 */

const overlayCls =
  "fixed inset-0 z-40 bg-ink/30 backdrop-blur-[2px] data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out";

function CloseButton({ className }: { className?: string }) {
  const t = useT();
  return (
    <Dialog.Close
      className={cn(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-subtle hover:text-ink sm:h-9 sm:w-9",
        className,
      )}
      aria-label={t("common.close")}
    >
      <X className="h-5 w-5" aria-hidden />
    </Dialog.Close>
  );
}

interface OverlayProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Accessible + visible title. */
  title: ReactNode;
  /** Small text above the title (e.g. "Рекомендация"). */
  eyebrow?: ReactNode;
  /** Line under the title. */
  description?: ReactNode;
  /** Extra header content (badges, icons) placed left of the title. */
  leading?: ReactNode;
  /** Sticky bottom actions. */
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Where focus goes after closing (default: Radix returns it to the previously focused element). */
  returnFocusTo?: () => HTMLElement | null | undefined;
}

function Header({ eyebrow, title, description, leading }: Pick<OverlayProps, "eyebrow" | "title" | "description" | "leading">) {
  return (
    <div className="flex items-start gap-3 border-b border-line px-4 pb-3 pt-3 sm:px-6 sm:pt-5">
      {leading && <div className="mt-0.5 shrink-0">{leading}</div>}
      <div className="min-w-0 flex-1">
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        <Dialog.Title className="text-[17px] font-semibold leading-6 text-ink">{title}</Dialog.Title>
        {description ? (
          <Dialog.Description className="mt-1 text-[13px] leading-[18px] text-ink-muted">{description}</Dialog.Description>
        ) : (
          <Dialog.Description className="sr-only">{typeof title === "string" ? title : ""}</Dialog.Description>
        )}
      </div>
      <CloseButton className="-mr-2 -mt-1" />
    </div>
  );
}

/** Grab handle shown on the phone bottom sheet (decorative). */
const Handle = () => <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" aria-hidden />;

export function Drawer({ open, onOpenChange, title, eyebrow, description, leading, footer, children, className, bodyClassName, returnFocusTo }: OverlayProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlayCls} />
        <Dialog.Content
          onCloseAutoFocus={(e) => {
            const el = returnFocusTo?.();
            if (el) {
              e.preventDefault();
              el.focus({ preventScroll: true });
            }
          }}
          className={cn(
            "fixed z-50 flex flex-col bg-surface focus:outline-none",
            // phone: bottom sheet
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl shadow-pop data-[state=open]:animate-sheet-up data-[state=closed]:animate-sheet-down",
            // ≥640: right panel
            "sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[min(500px,92vw)] sm:rounded-none sm:border-l sm:border-line sm:shadow-drawer sm:data-[state=open]:animate-drawer-in sm:data-[state=closed]:animate-drawer-out",
            className,
          )}
        >
          <Handle />
          <Header eyebrow={eyebrow} title={title} description={description} leading={leading} />
          <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6", bodyClassName)}>{children}</div>
          {footer && <div className="pb-safe border-t border-line bg-surface px-4 pt-3 sm:px-6 sm:pb-4">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Modal({
  open,
  onOpenChange,
  title,
  eyebrow,
  description,
  leading,
  footer,
  children,
  className,
  bodyClassName,
  size = "md",
}: OverlayProps & { size?: "md" | "lg" | "xl" }) {
  const w = { md: "sm:w-[min(560px,92vw)]", lg: "sm:w-[min(760px,92vw)]", xl: "sm:w-[min(1120px,94vw)]" }[size];
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlayCls} />
        <Dialog.Content
          className={cn(
            "fixed z-50 flex flex-col bg-surface shadow-pop focus:outline-none",
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl data-[state=open]:animate-sheet-up data-[state=closed]:animate-sheet-down",
            "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:max-h-[88vh] sm:rounded-2xl sm:border sm:border-line sm:data-[state=open]:animate-modal-in sm:data-[state=closed]:animate-modal-out",
            w,
            className,
          )}
        >
          <Handle />
          <Header eyebrow={eyebrow} title={title} description={description} leading={leading} />
          <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6", bodyClassName)}>{children}</div>
          {footer && <div className="pb-safe border-t border-line px-4 pt-3 sm:px-6 sm:pb-4">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

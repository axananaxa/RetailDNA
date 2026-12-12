import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/utils/cn";

export const TooltipProvider = TooltipPrimitive.Provider;

/**
 * Hover/focus hint. Never put information here that is not available elsewhere on the page —
 * tooltips are a shortcut, not the only path (touch & keyboard users).
 * On touch screens a tap on the trigger toggles the hint (Radix tooltips are hover/focus-only by default);
 * a tap elsewhere closes it.
 */
export function Tooltip({
  content,
  children,
  side = "top",
  className,
}: {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const touch = useRef(false);
  if (!content) return <>{children}</>;
  return (
    <TooltipPrimitive.Root open={open} onOpenChange={(o) => !touch.current && setOpen(o)}>
      <TooltipPrimitive.Trigger
        asChild
        onPointerDown={(e) => {
          touch.current = e.pointerType === "touch";
        }}
        onClick={() => {
          if (touch.current) setOpen((o) => !o);
        }}
        onPointerLeave={() => {
          if (!touch.current) setOpen(false);
        }}
      >
        {children}
      </TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          collisionPadding={12}
          onPointerDownOutside={() => {
            touch.current = false;
            setOpen(false);
          }}
          className={cn("z-50 max-w-xs rounded-md bg-ink px-2.5 py-1.5 text-[12px] leading-4 text-white shadow-pop", className)}
        >
          {content}
          <TooltipPrimitive.Arrow className="fill-ink" />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

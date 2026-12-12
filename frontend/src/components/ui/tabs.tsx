import * as TabsPrimitive from "@radix-ui/react-tabs";
import { createContext, forwardRef, useContext, type ComponentPropsWithoutRef, type ElementRef } from "react";
import { cn } from "@/utils/cn";

/**
 * Two looks:
 *  - "segmented" (default): compact switch for chart metrics / small views;
 *  - "underline": page-level sections (amber indicator under the active tab).
 */
type TabsVariant = "segmented" | "underline";
const VariantCtx = createContext<TabsVariant>("segmented");

export const Tabs = TabsPrimitive.Root;

export const TabsList = forwardRef<
  ElementRef<typeof TabsPrimitive.List>,
  ComponentPropsWithoutRef<typeof TabsPrimitive.List> & { variant?: TabsVariant }
>(({ className, variant = "segmented", ...props }, ref) => (
  <VariantCtx.Provider value={variant}>
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        variant === "segmented"
          ? "inline-flex h-9 max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-line bg-subtle p-0.5"
          : "flex w-full items-end gap-1 overflow-x-auto border-b border-line",
        className,
      )}
      {...props}
    />
  </VariantCtx.Provider>
));
TabsList.displayName = "TabsList";

export const TabsTrigger = forwardRef<ElementRef<typeof TabsPrimitive.Trigger>, ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>>(
  ({ className, ...props }, ref) => {
    const variant = useContext(VariantCtx);
    return (
      <TabsPrimitive.Trigger
        ref={ref}
        className={cn(
          "inline-flex shrink-0 items-center gap-2 whitespace-nowrap font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-hover",
          variant === "segmented"
            ? "h-[30px] rounded-md px-3 text-[13px] text-ink-muted hover:text-ink data-[state=active]:bg-surface data-[state=active]:text-ink data-[state=active]:shadow-raised"
            : "relative -mb-px min-h-11 justify-start whitespace-normal border-b-2 border-transparent px-3 py-2 text-left text-[14px] leading-[18px] text-ink-muted hover:text-ink data-[state=active]:border-primary data-[state=active]:text-ink sm:h-11 sm:whitespace-nowrap sm:py-0",
          className,
        )}
        {...props}
      />
    );
  },
);
TabsTrigger.displayName = "TabsTrigger";

export const TabsContent = forwardRef<ElementRef<typeof TabsPrimitive.Content>, ComponentPropsWithoutRef<typeof TabsPrimitive.Content>>(
  ({ className, ...props }, ref) => <TabsPrimitive.Content ref={ref} className={cn("mt-4 focus-visible:outline-none", className)} {...props} />,
);
TabsContent.displayName = "TabsContent";

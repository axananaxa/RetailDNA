import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/utils/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  icon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({ className, icon, ...props }, ref) => (
  <div className={cn("relative flex items-center", className)}>
    {icon && <span className="pointer-events-none absolute left-2.5 text-ink-faint">{icon}</span>}
    <input
      ref={ref}
      className={cn(
        "h-9 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-faint transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20",
        icon ? "pl-8" : "",
      )}
      {...props}
    />
  </div>
));
Input.displayName = "Input";

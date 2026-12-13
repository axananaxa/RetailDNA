import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/utils/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  icon?: ReactNode;
}

export const fieldClass =
  "h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-[14px] text-ink placeholder:text-ink-muted transition-colors hover:border-ink-faint focus:border-primary-hover focus:outline-none focus:ring-[3px] focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-faint";

export const Input = forwardRef<HTMLInputElement, InputProps>(({ className, icon, ...props }, ref) => (
  <div className={cn("relative flex items-center", className)}>
    {icon && <span className="pointer-events-none absolute left-3 text-ink-muted">{icon}</span>}
    <input ref={ref} className={cn(fieldClass, icon ? "pl-9" : "")} {...props} />
  </div>
));
Input.displayName = "Input";

import { forwardRef, type SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/utils/cn";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange"> {
  options: SelectOption[];
  placeholder?: string;
  label?: string;
  onValueChange?: (v: string) => void;
}

/** Native select styled to match — accessible and fast for long lists. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, options, placeholder, label, value, onValueChange, ...props }, ref) => (
    <label className={cn("relative inline-flex min-w-0 flex-col", className)}>
      {label && <span className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-muted">{label}</span>}
      <span className="relative flex items-center">
        <select
          ref={ref}
          value={value}
          onChange={(e) => onValueChange?.(e.target.value)}
          className={cn(
            "h-9 w-full appearance-none truncate rounded-lg border border-line-strong bg-surface pl-3 pr-8 text-sm text-ink transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20",
            !value && "text-ink-muted",
          )}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-ink-faint" />
      </span>
    </label>
  ),
);
Select.displayName = "Select";

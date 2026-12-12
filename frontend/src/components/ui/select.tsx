import { forwardRef, type SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/utils/cn";
import { fieldClass } from "./input";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange"> {
  options: SelectOption[];
  placeholder?: string;
  label?: string;
  onValueChange?: (v: string) => void;
  /** Tint the control when a value is chosen (filters). Off for sort selects. */
  highlight?: boolean;
}

/** Native select styled to match — accessible and fast for long lists. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, options, placeholder, label, value, onValueChange, highlight = true, ...props }, ref) => (
    <label className={cn("relative inline-flex min-w-0 flex-col", className)}>
      {label && <span className="mb-1.5 text-[12px] font-medium text-ink-muted">{label}</span>}
      <span className="relative flex items-center">
        <select
          ref={ref}
          value={value}
          onChange={(e) => onValueChange?.(e.target.value)}
          className={cn(fieldClass, "appearance-none truncate pr-8", value ? highlight && "border-primary/60 bg-primary-subtle/60" : "text-ink-muted")}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-ink-faint" aria-hidden />
      </span>
    </label>
  ),
);
Select.displayName = "Select";

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";

/**
 * primary   — amber fill, dark text (contrast 8:1); one per view, for the main action
 * secondary — white with a thin border (default)
 * tertiary  — text-only
 * outline   — alias of secondary (legacy name)
 * ghost     — alias of tertiary (legacy name)
 * danger    — destructive actions only
 */
export type ButtonVariant = "primary" | "secondary" | "tertiary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-sm";

const base =
  "inline-flex select-none items-center justify-center whitespace-nowrap rounded-md font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] active:duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-hover focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:pointer-events-none disabled:opacity-45";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-fg hover:bg-primary-hover active:bg-primary-strong active:text-white",
  secondary: "border border-line-strong bg-surface text-ink hover:border-ink-faint hover:bg-subtle active:bg-canvas",
  outline: "border border-line-strong bg-surface text-ink hover:border-ink-faint hover:bg-subtle active:bg-canvas",
  tertiary: "text-ink-soft hover:bg-ink/[0.05] hover:text-ink active:bg-ink/[0.08]",
  ghost: "text-ink-soft hover:bg-ink/[0.05] hover:text-ink active:bg-ink/[0.08]",
  danger: "bg-danger text-white hover:bg-danger-strong",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-[13px]",
  md: "h-9 gap-2 px-3.5 text-[14px]",
  lg: "h-10 gap-2 px-4 text-[14px]",
  icon: "h-9 w-9",
  "icon-sm": "h-8 w-8",
};

/** Class string for anything that should look like a button (e.g. a router <Link>). */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", className?: string): string {
  return cn(base, variants[variant], sizes[size], className);
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner instead of the leading icon and blocks repeated clicks while a request runs. */
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "secondary", size = "md", type = "button", loading, disabled, children, ...props }, ref) => (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />}
      {children}
    </button>
  ),
);
Button.displayName = "Button";

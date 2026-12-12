/** @type {import('tailwindcss').Config} */
// Colors are driven by CSS variables set from src/config/brand.ts at startup,
// so branding lives in exactly one place.
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', "Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      colors: {
        ink: { DEFAULT: v("ink"), soft: v("ink-soft"), muted: v("ink-muted"), faint: v("ink-faint") },
        canvas: v("canvas"),
        surface: v("surface"),
        subtle: v("subtle"),
        line: { DEFAULT: v("line"), strong: v("line-strong") },
        primary: {
          DEFAULT: v("primary"),
          hover: v("primary-hover"),
          strong: v("primary-strong"),
          soft: v("primary-soft"),
          subtle: v("primary-subtle"),
          fg: v("primary-fg"),
        },
        forecast: { DEFAULT: v("forecast"), strong: v("forecast-strong"), soft: v("forecast-soft") },
        success: { DEFAULT: v("success"), strong: v("success-strong"), soft: v("success-soft") },
        warning: { DEFAULT: v("warning"), strong: v("warning-strong"), soft: v("warning-soft") },
        danger: { DEFAULT: v("danger"), strong: v("danger-strong"), soft: v("danger-soft") },
        secondary: { DEFAULT: v("secondary"), soft: v("secondary-soft") },
        scenario: { DEFAULT: v("scenario"), soft: v("scenario-soft") },
        historical: { DEFAULT: v("historical"), soft: v("historical-soft") },
        risk: {
          low: v("risk-low"), "low-soft": v("risk-low-soft"),
          medium: v("risk-medium"), "medium-soft": v("risk-medium-soft"),
          high: v("risk-high"), "high-soft": v("risk-high-soft"),
        },
      },
      borderRadius: { xl: "12px", lg: "10px", md: "8px", sm: "6px" },
      boxShadow: {
        card: "0 1px 2px rgba(16,24,40,0.04)",
        raised: "0 1px 3px rgba(16,24,40,0.06), 0 1px 2px rgba(16,24,40,0.04)",
        pop: "0 12px 32px rgba(16,24,40,0.12), 0 2px 6px rgba(16,24,40,0.06)",
      },
      fontSize: {
        "2xs": ["11px", "14px"],
        xs: ["12px", "16px"],
        sm: ["13px", "18px"],
        base: ["14px", "20px"],
        lg: ["16px", "24px"],
        xl: ["20px", "28px"],
        "2xl": ["24px", "32px"],
        "3xl": ["28px", "36px"],
        kpi: ["30px", "36px"],
      },
      maxWidth: { content: "1600px" },
      transitionDuration: { DEFAULT: "180ms" },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        "fade-in": { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "none" } },
        "overlay-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "sheet-in-left": { from: { transform: "translateX(-100%)" }, to: { transform: "none" } },
        "sheet-in-right": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
      },
      animation: {
        shimmer: "shimmer 1.4s infinite",
        "fade-in": "fade-in 200ms ease-out both",
        "overlay-in": "overlay-in 180ms ease-out",
        "sheet-in-left": "sheet-in-left 200ms ease-out",
        "sheet-in-right": "sheet-in-right 200ms ease-out",
      },
    },
  },
  plugins: [],
};

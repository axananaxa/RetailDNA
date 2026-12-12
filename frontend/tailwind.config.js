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
        line: { DEFAULT: v("line"), strong: v("line-strong") },
        primary: { DEFAULT: v("primary"), strong: v("primary-strong"), soft: v("primary-soft"), fg: v("primary-fg") },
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
        card: "0 1px 2px rgba(11,27,51,0.04), 0 1px 3px rgba(11,27,51,0.06)",
        pop: "0 8px 24px rgba(11,27,51,0.12), 0 2px 6px rgba(11,27,51,0.06)",
      },
      fontSize: { "2xs": ["11px", "14px"] },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: { shimmer: "shimmer 1.4s infinite" },
    },
  },
  plugins: [],
};

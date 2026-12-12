import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { translate, type Lang } from "@/i18n";

/** Catches render errors inside a page so the shell (sidebar, search) stays usable. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string; lang?: Lang }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Page render error:", error, info.componentStack);
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    const lang = this.props.lang ?? "ru";
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-xl border border-line bg-surface p-8 text-center shadow-card">
        <div className="mx-auto mb-3 w-fit rounded-full bg-risk-high-soft p-2.5 text-risk-high">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="text-[15px] font-semibold text-ink">{translate(lang, "boundary.title")}</div>
        <p className="mt-1 text-[13px] text-ink-muted">{translate(lang, "boundary.text")}</p>
        <p className="mt-2 break-words font-mono text-[11.5px] text-ink-faint">{this.state.error.message}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary-strong"
        >
          {translate(lang, "boundary.reload")}
        </button>
      </div>
    );
  }
}

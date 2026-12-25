import { Component, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { say } from "@/lib/say";

const home = import.meta.env.BASE_URL;

/**
 * Keeps a page that fails from leaving a blank screen: the menu stays, the customer can reload, and
 * the server's log says what happened. Moving to another page (a new `page`) clears it.
 */
export class ErrorBoundary extends Component<{ page?: string; full?: boolean; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err: Error, info: { componentStack?: string | null }) {
    const body = { message: String(err?.message ?? err).slice(0, 500), page: window.location.pathname.slice(0, 200), where: (info.componentStack ?? "").slice(0, 3000) };
    fetch("/api/site-errors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
  }
  componentDidUpdate(before: { page?: string }) {
    if (this.state.failed && before.page !== this.props.page) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className={this.props.full ? "flex min-h-screen items-center justify-center bg-background p-4 text-foreground" : "flex justify-center py-12"}>
        <div className="max-w-md space-y-4 rounded-xl border border-border bg-card p-6 text-center">
          <TriangleAlert className="mx-auto h-8 w-8 text-amber-500" aria-hidden />
          <h1 className="text-xl font-bold">{say("This page ran into a problem")}</h1>
          <p className="text-sm text-muted-foreground">{say("Your trades are safe. Reload the page, and if it happens again, tell us what you were doing.")}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">{say("Reload")}</button>
            <a href={home} className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted">{say("Back to the dashboard")}</a>
            {!this.props.full && <a href={`${home}feedback`} className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted">{say("Tell us")}</a>}
          </div>
        </div>
      </div>
    );
  }
}

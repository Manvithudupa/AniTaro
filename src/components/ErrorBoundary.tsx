import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logDevError } from "@/lib/logger";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    logDevError("Route render failed", { error, componentStack: info.componentStack });
  }

  private retry = () => {
    this.setState({ hasError: false, error: null });
  };

  override render() {
    if (!this.state.hasError) return this.props.children;

    const route =
      typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "";

    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-border">
            <AlertTriangle className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-medium">This page could not be displayed</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Try the page again, or reload if the problem continues. Your watchlist and progress
            are saved.
          </p>

          {route && (
            <p className="mt-3 break-all font-mono text-xs text-muted-foreground">
              Route: {route}
            </p>
          )}

          {import.meta.env.DEV && this.state.error && (
            <pre className="mt-4 max-h-40 overflow-auto rounded-md border border-border/60 bg-card p-3 text-left text-xs text-destructive">
              {this.state.error.message}
            </pre>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={this.retry} className="gap-2">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Reload
            </Button>
            <a href="/">
              <Button variant="ghost">Go home</Button>
            </a>
          </div>
        </div>
      </div>
    );
  }
}

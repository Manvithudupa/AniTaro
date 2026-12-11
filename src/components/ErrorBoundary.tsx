import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // The fallback below is the user-facing report; nothing is logged to the console.
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-border">
            <AlertTriangle className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-medium">This page stopped responding</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Reload the page to try again. Your watchlist and progress are saved.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={() => window.location.reload()} className="gap-2">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Reload
            </Button>
            <a href="/">
              <Button variant="outline">Go home</Button>
            </a>
          </div>
        </div>
      </div>
    );
  }
}

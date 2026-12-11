import { AlertCircle, Home, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  showHomeLink?: boolean;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong",
  message = "The content could not be loaded.",
  onRetry,
  showHomeLink = true,
  className,
}: ErrorStateProps) {
  return (
    <div className={cn("flex min-h-[50vh] items-center justify-center px-4 py-16", className)}>
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full border border-border">
          <AlertCircle className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-medium text-foreground">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{message}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {onRetry && (
            <Button onClick={onRetry} className="gap-2">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          )}
          {showHomeLink && (
            <Link to="/">
              <Button variant="outline" className="gap-2">
                <Home className="h-4 w-4" aria-hidden="true" />
                Go home
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

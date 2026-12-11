import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="shell flex h-16 items-center">
        <Link to="/" className="text-lg font-semibold tracking-tight">
          AniTaro
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-24">
        <div className="max-w-sm text-center">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">404</p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">Page not found</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            This address does not match any page in AniTaro.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/">
              <Button>Go home</Button>
            </Link>
            <Link to="/search">
              <Button variant="outline" className="gap-2">
                <Search className="h-4 w-4" aria-hidden="true" />
                Search
              </Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

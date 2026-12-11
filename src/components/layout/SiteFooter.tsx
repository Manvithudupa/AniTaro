import { Link } from "react-router-dom";

const YEAR = new Date().getFullYear();

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-border/60">
      <div className="shell py-10">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-md">
            <Link to="/" className="text-base font-semibold tracking-tight text-foreground">
              AniTaro
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Catalog data is provided by AniList. Playback uses the unofficial Kenjitsu API.
              AniTaro does not host or distribute media.
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Link to="/category/trending" className="text-muted-foreground hover:text-foreground">
              Browse
            </Link>
            <Link to="/schedule" className="text-muted-foreground hover:text-foreground">
              Schedule
            </Link>
            <Link to="/search" className="text-muted-foreground hover:text-foreground">
              Search
            </Link>
            <Link to="/watchlist" className="text-muted-foreground hover:text-foreground">
              Watchlist
            </Link>
          </nav>
        </div>
        <p className="mt-8 text-xs text-muted-foreground/80">© {YEAR} AniTaro</p>
      </div>
    </footer>
  );
}

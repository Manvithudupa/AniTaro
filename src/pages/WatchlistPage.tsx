import { useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  Eye,
  List,
  Loader2,
  LogIn,
  Trash2,
  XCircle,
} from "lucide-react";
import Header from "@/components/layout/Header";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { POSTER_GRID } from "@/components/anime/AnimeSection";
import { PosterImage } from "@/components/ui/poster-image";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonGrid } from "@/components/ui/skeleton-card";
import { Button } from "@/components/ui/button";
import { useWatchlist, type WatchlistStatus } from "@/hooks/useWatchlist";
import { useAuth } from "@/hooks/auth-context";
import { animePath } from "@/lib/api";
import { cn } from "@/lib/utils";

const STATUS_CONFIG: Record<WatchlistStatus, { label: string; icon: typeof Eye }> = {
  watching: { label: "Watching", icon: Eye },
  completed: { label: "Completed", icon: CheckCircle2 },
  plan_to_watch: { label: "Plan to watch", icon: Clock },
  dropped: { label: "Dropped", icon: XCircle },
};

type Filter = WatchlistStatus | "all";

export default function WatchlistPage() {
  const { user, loading: authLoading } = useAuth();
  const { watchlist, loading, error, removeFromWatchlist, refreshWatchlist } = useWatchlist();
  const [filter, setFilter] = useState<Filter>("all");
  const [removingId, setRemovingId] = useState<string | null>(null);

  const filteredList =
    filter === "all" ? watchlist : watchlist.filter((item) => item.status === filter);

  const handleRemove = async (animeId: string) => {
    if (removingId) return;
    setRemovingId(animeId);
    try {
      await removeFromWatchlist(animeId);
    } finally {
      setRemovingId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="shell py-10">
          <div className="h-8 w-40 shimmer rounded" />
          <div className="mt-8">
            <SkeletonGrid count={6} />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="shell py-16">
          <h1 className="sr-only">Watchlist</h1>
          <EmptyState
            icon={LogIn}
            title="Sign in to view your watchlist"
            description="Your watchlist keeps track of what you are watching and what comes next."
            action={
              <Link to="/login">
                <Button>Sign in</Button>
              </Link>
            }
          />
        </main>
        <SiteFooter />
      </div>
    );
  }

  const filters: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "All", count: watchlist.length },
    ...(Object.keys(STATUS_CONFIG) as WatchlistStatus[]).map((status) => ({
      value: status,
      label: STATUS_CONFIG[status].label,
      count: watchlist.filter((item) => item.status === status).length,
    })),
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="shell py-10 md:py-14">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Watchlist</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {watchlist.length === 0
              ? "Titles you save will appear here."
              : `${watchlist.length} saved ${watchlist.length === 1 ? "title" : "titles"}.`}
          </p>
        </div>

        <div role="group" aria-label="Filter watchlist" className="mt-6 flex flex-wrap gap-2">
          {filters.map((option) => {
            const active = filter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border/60 text-muted-foreground hover:border-border hover:text-foreground"
                )}
              >
                {option.label}
                <span className="text-xs tabular-nums opacity-70">{option.count}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-8">
          {error ? (
            <ErrorState
              title="Watchlist unavailable"
              message={error}
              onRetry={() => refreshWatchlist()}
              showHomeLink={false}
            />
          ) : loading ? (
            <SkeletonGrid count={6} />
          ) : filteredList.length === 0 ? (
            <EmptyState
              icon={List}
              title={
                filter === "all"
                  ? "Your watchlist is empty"
                  : `Nothing in ${STATUS_CONFIG[filter].label.toLowerCase()}`
              }
              description={
                filter === "all"
                  ? "Open any title and choose Add to list to save it here."
                  : "Change the filter or add a title with this status."
              }
              action={
                filter === "all" ? (
                  <Link to="/category/trending">
                    <Button variant="outline">Browse anime</Button>
                  </Link>
                ) : (
                  <Button variant="outline" onClick={() => setFilter("all")}>
                    Show all
                  </Button>
                )
              }
            />
          ) : (
            <div className={POSTER_GRID}>
              {filteredList.map((item) => {
                const config = STATUS_CONFIG[item.status];
                const StatusIcon = config.icon;
                const removing = removingId === item.anime_id;

                return (
                  <div key={item.id} className="group relative min-w-0">
                    <Link to={animePath({ id: item.anime_id })} className="block">
                      <div className="relative aspect-[2/3] overflow-hidden rounded-md border border-border/60 bg-secondary">
                        <PosterImage
                          src={item.anime_poster}
                          alt={item.anime_name}
                          className="transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      </div>
                      <h2 className="mt-2.5 line-clamp-2 text-sm font-medium leading-snug">
                        {item.anime_name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {config.label}
                      </p>
                    </Link>

                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => handleRemove(item.anime_id)}
                      disabled={removing}
                      aria-label={`Remove ${item.anime_name} from watchlist`}
                      className="absolute right-2 top-2 h-9 w-9 border-border/70 bg-background/90 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                    >
                      {removing ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

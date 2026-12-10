import { useCallback, useMemo } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Header from "@/components/layout/Header";
import AnimeCard from "@/components/anime/AnimeCard";
import { SkeletonCard } from "@/components/ui/skeleton-card";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import {
  animePath,
  describeKenjitsuError,
  formatSeasonLabel,
  getAniListAiringSchedule,
  getAniListSeason,
  getAniListTop,
  getCurrentAniListSeason,
  isAniListTopCategory,
  parsePage,
  toScheduleDate,
  type AniListTopCategory,
  type Anime,
} from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";

type CategoryKey = AniListTopCategory | "season";

const CATEGORY_META: Record<CategoryKey, { title: string; endpoint: string }> = {
  airing: { title: "Currently Airing", endpoint: "top/airing" },
  trending: { title: "Trending Now", endpoint: "top/trending" },
  popular: { title: "Popular Anime", endpoint: "top/popular" },
  upcoming: { title: "Upcoming Anime", endpoint: "top/upcoming" },
  rating: { title: "Top Rated", endpoint: "top/rating" },
  season: { title: "This Season", endpoint: "season" },
};

function isCategoryKey(value: string | undefined): value is CategoryKey {
  return value === "season" || isAniListTopCategory(value);
}

function parseDate(value: string | null): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return toScheduleDate();
}

function formatAiringTime(timestamp?: number): string | undefined {
  if (!timestamp) return undefined;
  return new Date(timestamp * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function CategoryPage() {
  const { category } = useParams<{ category?: string }>();
  const location = useLocation();
  const isSchedule = location.pathname === "/schedule";
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePage(searchParams.get("page"));

  const season = useMemo(() => getCurrentAniListSeason(), []);
  const categoryKey = isCategoryKey(category) ? category : undefined;
  const meta = categoryKey ? CATEGORY_META[categoryKey] : undefined;

  const listQuery = useQuery({
    queryKey: kenjitsuKeys.anilistList(meta?.endpoint ?? "invalid", {
      page,
      ...(categoryKey === "season" ? { season: season.season, year: season.year } : {}),
    }),
    queryFn: ({ signal }) => {
      if (categoryKey === "season") {
        return getAniListSeason(season.season, season.year, page, signal);
      }
      return getAniListTop((categoryKey ?? "airing") as AniListTopCategory, page, signal);
    },
    enabled: !!meta && !isSchedule,
    retry: 1,
  });

  const scheduleDate = parseDate(searchParams.get("date"));
  const scheduleQuery = useQuery({
    queryKey: kenjitsuKeys.anilistSchedule(scheduleDate, page),
    queryFn: ({ signal }) => getAniListAiringSchedule(scheduleDate, page, signal),
    enabled: isSchedule,
  });

  const changePage = useCallback(
    (newPage: number) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("page", String(newPage));
        return next;
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [setSearchParams]
  );

  const changeDate = (date: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("date", date);
      next.delete("page");
      return next;
    });
  };

  const shiftDate = (days: number) => {
    const [year, month, day] = scheduleDate.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    date.setDate(date.getDate() + days);
    changeDate(toScheduleDate(date));
  };

  const title = isSchedule
    ? "Airing Schedule"
    : meta?.title ?? (categoryKey === "season" ? formatSeasonLabel(season.season, season.year) : "Anime");

  const activeQuery = isSchedule ? scheduleQuery : listQuery;
  const items: Anime[] = activeQuery.data?.items ?? [];

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="pt-24 pb-16">
        <div className="container mx-auto px-4">
          <h1 className="text-3xl font-bold mb-2">{title}</h1>

          {isSchedule ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3 mb-6">
                <Button variant="outline" size="icon" onClick={() => shiftDate(-1)} aria-label="Previous day">
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <label className="flex items-center gap-2 text-sm">
                  <CalendarDays className="w-4 h-4 text-primary" />
                  <input
                    type="date"
                    value={scheduleDate}
                    onChange={(event) => event.target.value && changeDate(event.target.value)}
                    className="h-9 rounded-md border border-border bg-muted/50 px-3 text-sm"
                  />
                </label>
                <Button variant="outline" size="icon" onClick={() => shiftDate(1)} aria-label="Next day">
                  <ChevronRight className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => changeDate(toScheduleDate())}>
                  Today
                </Button>
              </div>

              {scheduleQuery.error ? (
                <ErrorState
                  title="Schedule unavailable"
                  message={describeKenjitsuError(scheduleQuery.error)}
                  onRetry={() => scheduleQuery.refetch()}
                  showHomeLink={false}
                />
              ) : scheduleQuery.isLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 8 }).map((_, index) => (
                    <div key={index} className="h-24 shimmer rounded-xl" />
                  ))}
                </div>
              ) : items.length === 0 ? (
                <p className="text-muted-foreground text-center py-16">
                  No anime airing on this date.
                </p>
              ) : (
                <div className="space-y-3">
                  {items.map((anime) => (
                    <Link
                      key={anime.id}
                      to={animePath(anime)}
                      className="flex items-center gap-4 p-3 rounded-xl bg-card hover:bg-muted/50 transition-colors"
                    >
                      <img
                        src={anime.poster}
                        alt={anime.name}
                        className="w-14 h-20 object-cover rounded-lg flex-shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <h2 className="font-medium line-clamp-2">{anime.name}</h2>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-muted-foreground">
                          {anime.type && <span>{anime.type}</span>}
                          {anime.nextAiringEpisode?.episode && (
                            <span>Episode {anime.nextAiringEpisode.episode}</span>
                          )}
                          {formatAiringTime(anime.nextAiringEpisode?.airingAt) && (
                            <span>• {formatAiringTime(anime.nextAiringEpisode?.airingAt)}</span>
                          )}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    </Link>
                  ))}
                </div>
              )}

              <Pagination
                page={page}
                currentPage={scheduleQuery.data?.currentPage}
                lastPage={scheduleQuery.data?.lastPage}
                hasNextPage={scheduleQuery.data?.hasNextPage}
                onChange={changePage}
              />
            </div>
          ) : !meta ? (
            <div className="text-center py-16 space-y-3">
              <p className="text-lg text-muted-foreground">This catalog view is not available.</p>
              <p className="text-sm text-muted-foreground">
                AniList exposes top lists, seasons and the airing schedule.
              </p>
              <Link to="/">
                <Button variant="outline">Back to Home</Button>
              </Link>
            </div>
          ) : (
            <>
              {listQuery.error ? (
                <ErrorState
                  title="Content unavailable"
                  message={describeKenjitsuError(listQuery.error)}
                  onRetry={() => listQuery.refetch()}
                  showHomeLink={false}
                />
              ) : listQuery.isLoading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                  {Array.from({ length: 18 }).map((_, index) => (
                    <SkeletonCard key={index} />
                  ))}
                </div>
              ) : items.length > 0 ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 mt-6">
                    {items.map((anime, index) => (
                      <AnimeCard key={anime.id} anime={anime} index={index} />
                    ))}
                  </div>

                  <Pagination
                    page={page}
                    currentPage={listQuery.data?.currentPage}
                    lastPage={listQuery.data?.lastPage}
                    hasNextPage={listQuery.data?.hasNextPage}
                    onChange={changePage}
                  />
                </>
              ) : (
                <div className="text-center py-16">
                  <p className="text-lg text-muted-foreground">No anime found in this category.</p>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

function Pagination({
  page,
  currentPage,
  lastPage,
  hasNextPage,
  onChange,
}: {
  page: number;
  currentPage?: number;
  lastPage?: number | null;
  hasNextPage?: boolean;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-center gap-4 mt-8">
      <Button variant="outline" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        <ChevronLeft className="w-4 h-4 mr-1" />
        Previous
      </Button>
      <span className="text-sm text-muted-foreground">
        Page {currentPage ?? page}
        {lastPage ? ` of ${lastPage}` : ""}
      </span>
      <Button variant="outline" onClick={() => onChange(page + 1)} disabled={!hasNextPage}>
        Next
        <ChevronRight className="w-4 h-4 ml-1" />
      </Button>
    </div>
  );
}

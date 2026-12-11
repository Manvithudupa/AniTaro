import { useCallback, useMemo } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, Compass } from "lucide-react";
import Header from "@/components/layout/Header";
import { SiteFooter } from "@/components/layout/SiteFooter";
import AnimeCard from "@/components/anime/AnimeCard";
import { POSTER_GRID } from "@/components/anime/AnimeSection";
import { PosterImage } from "@/components/ui/poster-image";
import { SkeletonGrid } from "@/components/ui/skeleton-card";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

const CATEGORY_META: Record<CategoryKey, { title: string; description: string; endpoint: string }> = {
  airing: {
    title: "Airing now",
    description: "Titles currently airing, from AniList.",
    endpoint: "top/airing",
  },
  trending: {
    title: "Trending",
    description: "Titles gaining attention right now.",
    endpoint: "top/trending",
  },
  popular: {
    title: "Popular",
    description: "The most popular titles on AniList.",
    endpoint: "top/popular",
  },
  upcoming: {
    title: "Upcoming",
    description: "Titles scheduled to air.",
    endpoint: "top/upcoming",
  },
  rating: {
    title: "Top rated",
    description: "The highest rated titles on AniList.",
    endpoint: "top/rating",
  },
  season: {
    title: "This season",
    description: "Currently airing this season.",
    endpoint: "season",
  },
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
  const date = new Date(timestamp * 1000);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatScheduleDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function pretty(value?: string): string | undefined {
  if (!value) return undefined;
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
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
    retry: 1,
  });

  const changePage = useCallback(
    (nextPage: number) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        next.set("page", String(nextPage));
        return next;
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [setSearchParams]
  );

  const changeDate = (date: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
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
    ? "Airing schedule"
    : categoryKey === "season"
      ? `${formatSeasonLabel(season.season, season.year)} anime`
      : meta?.title ?? "Anime";

  const description = isSchedule
    ? `Titles airing on ${formatScheduleDate(scheduleDate)}.`
    : meta?.description;

  const activeQuery = isSchedule ? scheduleQuery : listQuery;
  const items: Anime[] = activeQuery.data?.items ?? [];

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="shell py-10 md:py-14">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
          {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
        </div>

        {isSchedule ? (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-card p-3">
              <Button
                variant="outline"
                size="icon"
                onClick={() => shiftDate(-1)}
                aria-label="Previous day"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>

              <div className="relative">
                <CalendarDays
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <label htmlFor="schedule-date" className="sr-only">
                  Schedule date
                </label>
                <Input
                  id="schedule-date"
                  type="date"
                  value={scheduleDate}
                  onChange={(event) => event.target.value && changeDate(event.target.value)}
                  className="w-[11.5rem] pl-9"
                />
              </div>

              <Button
                variant="outline"
                size="icon"
                onClick={() => shiftDate(1)}
                aria-label="Next day"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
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
              <div className="space-y-2" aria-hidden="true">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div key={index} className="h-[96px] w-full shimmer rounded-lg" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="Nothing airing that day"
                description="AniList has no broadcasts scheduled for this date. Try another day."
                action={
                  <Button variant="outline" onClick={() => changeDate(toScheduleDate())}>
                    Back to today
                  </Button>
                }
              />
            ) : (
              <ul className="space-y-2">
                {items.map((anime) => {
                  const time = formatAiringTime(anime.nextAiringEpisode?.airingAt);
                  const metaLine = [
                    anime.type,
                    anime.nextAiringEpisode?.episode
                      ? `Episode ${anime.nextAiringEpisode.episode}`
                      : undefined,
                    time,
                  ].filter((value): value is string => Boolean(value));

                  return (
                    <li key={anime.id}>
                      <Link
                        to={animePath(anime)}
                        className="flex items-center gap-4 rounded-lg border border-border/60 bg-card px-4 py-3 transition-colors hover:bg-secondary/40"
                      >
                        <div className="h-[72px] w-[52px] shrink-0 overflow-hidden rounded border border-border/60 bg-secondary">
                          <PosterImage src={anime.poster} alt={anime.name} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h2 className="line-clamp-1 text-sm font-medium">{anime.name}</h2>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {metaLine.join(" · ")}
                          </p>
                        </div>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            <PaginationBar
              page={page}
              currentPage={scheduleQuery.data?.currentPage}
              lastPage={scheduleQuery.data?.lastPage}
              hasNextPage={scheduleQuery.data?.hasNextPage}
              onChange={changePage}
            />
          </>
        ) : !meta ? (
          <EmptyState
            icon={Compass}
            title="This catalog view is not available"
            description="AniList exposes top lists, seasons, and the airing schedule."
            action={
              <Link to="/">
                <Button variant="outline">Back to home</Button>
              </Link>
            }
          />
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
              <SkeletonGrid count={18} />
            ) : items.length > 0 ? (
              <>
                <div className={POSTER_GRID}>
                  {items.map((anime) => (
                    <AnimeCard key={anime.id} anime={anime} />
                  ))}
                </div>

                <PaginationBar
                  page={page}
                  currentPage={listQuery.data?.currentPage}
                  lastPage={listQuery.data?.lastPage}
                  hasNextPage={listQuery.data?.hasNextPage}
                  onChange={changePage}
                />
              </>
            ) : (
              <EmptyState
                title="No titles in this list"
                description="AniList returned an empty list. Try again in a moment."
                action={
                  <Button variant="outline" onClick={() => listQuery.refetch()}>
                    Retry
                  </Button>
                }
              />
            )}
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

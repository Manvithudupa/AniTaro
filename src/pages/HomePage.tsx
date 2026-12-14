import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Play, X } from "lucide-react";
import Header from "@/components/layout/Header";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SectionHeader } from "@/components/layout/SectionHeader";
import SpotlightCarousel from "@/components/anime/SpotlightCarousel";
import AnimeSection, { POSTER_GRID } from "@/components/anime/AnimeSection";
import TopAnimeList from "@/components/anime/TopAnimeList";
import { PosterImage } from "@/components/ui/poster-image";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonSection, SkeletonSpotlight } from "@/components/ui/skeleton-card";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { describeKenjitsuError, getAniListHome, watchPath } from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";
import {
  continueWatchingKey,
  getContinueWatching,
  removeContinueWatching,
  type ContinueWatchingEntry,
} from "@/hooks/useContinueWatching";

const SECTION_LABELS: Record<string, string> = {
  spotlight: "spotlight",
  trending: "trending",
  popular: "popular",
  topRated: "top rated",
  thisSeason: "this season",
  upcoming: "upcoming",
  airingToday: "airing today",
};

export default function HomePage() {
  const [continueWatching, setContinueWatching] = useState<ContinueWatchingEntry[]>([]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: kenjitsuKeys.anilistHome(),
    queryFn: ({ signal }) => getAniListHome(signal),
  });

  useEffect(() => {
    setContinueWatching(getContinueWatching());
  }, []);

  const handleRemove = (entry: ContinueWatchingEntry) => {
    removeContinueWatching(entry.animeId);
    setContinueWatching((previous) =>
      previous.filter((item) => continueWatchingKey(item) !== continueWatchingKey(entry))
    );
  };

  const hasSections =
    !!data &&
    [
      data.trending,
      data.popular,
      data.topRated,
      data.thisSeason,
      data.upcoming,
      data.airingToday,
    ].some((section) => section.length > 0);

  return (
    <div className="min-h-screen bg-background">
      <Header />

      {error ? (
        <ErrorState
          title="Content unavailable"
          message={describeKenjitsuError(error)}
          onRetry={() => refetch()}
          className="min-h-[60vh]"
        />
      ) : (
        <>
          {isLoading ? (
            <SkeletonSpotlight />
          ) : data?.spotlightAnimes?.length ? (
            <SpotlightCarousel animes={data.spotlightAnimes} />
          ) : null}

          <main className="shell pb-8 pt-4">
            {data && data.failedSections.length > 0 && (
              <div
                role="status"
                className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-2 text-sm text-muted-foreground"
              >
                <span>
                  Some sections could not be loaded:{" "}
                  {data.failedSections
                    .map((section) => SECTION_LABELS[section] ?? section)
                    .join(", ")}
                  .
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={isLoading}
                >
                  Retry
                </Button>
              </div>
            )}

            {continueWatching.length > 0 && (
              <section className="py-8 md:py-10">
                <SectionHeader
                  title="Continue watching"
                  description="Pick up where you stopped."
                />
                <div className={POSTER_GRID}>
                  {continueWatching.map((entry) => (
                    <div key={continueWatchingKey(entry)} className="group relative min-w-0">
                      <Link
                        to={watchPath(
                          { id: entry.animeId },
                          { episodeId: entry.episodeId, provider: entry.provider }
                        )}
                        className="block"
                      >
                        <div className="relative aspect-[2/3] overflow-hidden rounded-md border border-border/60 bg-secondary">
                          <PosterImage
                            src={entry.animePoster}
                            alt={entry.animeName}
                            className="transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/80 via-black/10 to-transparent p-3">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white">
                              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                              Episode {entry.episodeNumber}
                            </span>
                          </div>
                        </div>
                        <h3 className="mt-2.5 line-clamp-2 text-sm font-medium leading-snug">
                          {entry.animeName}
                        </h3>
                      </Link>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={`Remove ${entry.animeName} from continue watching`}
                        onClick={() => handleRemove(entry)}
                        className="absolute right-2 top-2 h-9 w-9 border-border/70 bg-background/90"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {isLoading ? (
              <>
                <SkeletonSection />
                <SkeletonSection />
                <SkeletonSection />
              </>
            ) : data && hasSections ? (
              <>
                <AnimeSection
                  title="Trending now"
                  animes={data.trending}
                  viewAllLink="/category/trending"
                />

                <TopAnimeList
                  tabs={[
                    { key: "trending", label: "Trending", animes: data.trending },
                    { key: "popular", label: "Popular", animes: data.popular },
                    { key: "rating", label: "Top rated", animes: data.topRated },
                  ]}
                />

                <AnimeSection
                  title="Popular"
                  animes={data.popular}
                  viewAllLink="/category/popular"
                />

                <AnimeSection
                  title={`${data.seasonLabel} season`}
                  description="Currently airing this season."
                  animes={data.thisSeason}
                  viewAllLink="/category/season"
                />

                <AnimeSection
                  title="Top rated"
                  animes={data.topRated}
                  viewAllLink="/category/rating"
                />

                <AnimeSection
                  title="Upcoming"
                  animes={data.upcoming}
                  viewAllLink="/category/upcoming"
                />

                <AnimeSection
                  title="Airing today"
                  animes={data.airingToday}
                  viewAllLink="/schedule"
                />
              </>
            ) : (
              <div className="py-16">
                <EmptyState
                  title="No titles available"
                  description="AniList did not return any lists right now. Try again in a moment."
                  action={
                    <Button variant="outline" onClick={() => refetch()}>
                      Retry
                    </Button>
                  }
                />
              </div>
            )}
          </main>
        </>
      )}

      <SiteFooter />
    </div>
  );
}

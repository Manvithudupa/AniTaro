import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Play, X } from "lucide-react";
import Header from "@/components/layout/Header";
import SpotlightCarousel from "@/components/anime/SpotlightCarousel";
import AnimeSwiperSection from "@/components/anime/AnimeSwiperSection";
import TopAnimeList from "@/components/anime/TopAnimeList";
import { SkeletonSpotlight, SkeletonSection } from "@/components/ui/skeleton-card";
import { ErrorState } from "@/components/ui/error-state";
import { describeKenjitsuError, getAniListHome, watchPath } from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";
import {
  continueWatchingKey,
  getContinueWatching,
  removeContinueWatching,
  type ContinueWatchingEntry,
} from "@/hooks/useContinueWatching";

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
    setContinueWatching((prev) => prev.filter((item) => continueWatchingKey(item) !== continueWatchingKey(entry)));
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      {error ? (
        <div className="pt-16">
          <ErrorState
            title="Content unavailable"
            message={describeKenjitsuError(error)}
            onRetry={() => refetch()}
          />
        </div>
      ) : (
        <>
          {isLoading ? (
            <SkeletonSpotlight />
          ) : (
            data?.spotlightAnimes && data.spotlightAnimes.length > 0 && (
              <SpotlightCarousel animes={data.spotlightAnimes} />
            )
          )}

          <main className="container mx-auto px-4 -mt-8 relative z-10">
            {continueWatching.length > 0 && (
              <section className="py-6">
                <h2 className="text-2xl font-bold mb-4">Continue Watching</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {continueWatching.map((entry) => (
                    <div key={continueWatchingKey(entry)} className="relative group">
                      <button
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          handleRemove(entry);
                        }}
                        aria-label={`Remove ${entry.animeName} from continue watching`}
                        className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-background/80 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-destructive hover:text-destructive-foreground"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <Link
                        to={watchPath(
                          { id: entry.animeId },
                          { episodeId: entry.episodeId, provider: entry.provider }
                        )}
                        className="block rounded-xl overflow-hidden card-hover"
                      >
                        <img
                          src={entry.animePoster}
                          alt={entry.animeName}
                          className="w-full aspect-[3/4] object-cover transition-transform group-hover:scale-110"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent" />
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <div className="w-12 h-12 rounded-full bg-foreground/90 flex items-center justify-center">
                            <Play className="w-5 h-5 text-background fill-current" />
                          </div>
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 p-3">
                          <p className="text-sm font-medium line-clamp-2">{entry.animeName}</p>
                          <p className="text-xs text-muted-foreground mt-1">Episode {entry.episodeNumber}</p>
                        </div>
                      </Link>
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
            ) : (
              data && (
                <>
                  <AnimeSwiperSection
                    title="Trending Now"
                    animes={data.trending}
                    viewAllLink="/category/trending"
                    sectionId="trending"
                  />

                  <TopAnimeList
                    tabs={[
                      { key: "trending", label: "Trending", animes: data.trending },
                      { key: "popular", label: "Popular", animes: data.popular },
                      { key: "rating", label: "Top Rated", animes: data.topRated },
                    ]}
                  />

                  <AnimeSwiperSection
                    title="Popular"
                    animes={data.popular}
                    viewAllLink="/category/popular"
                    sectionId="popular"
                  />

                  <AnimeSwiperSection
                    title={`${data.seasonLabel} Season`}
                    animes={data.thisSeason}
                    viewAllLink="/category/season"
                    sectionId="season"
                  />

                  <AnimeSwiperSection
                    title="Top Rated"
                    animes={data.topRated}
                    viewAllLink="/category/rating"
                    sectionId="rating"
                  />

                  <AnimeSwiperSection
                    title="Upcoming Anime"
                    animes={data.upcoming}
                    viewAllLink="/category/upcoming"
                    sectionId="upcoming"
                  />

                  <AnimeSwiperSection
                    title="Airing Today"
                    animes={data.airingToday}
                    viewAllLink="/schedule"
                    sectionId="airing"
                  />
                </>
              )
            )}
          </main>

          <footer className="border-t border-border mt-16 py-8">
            <div className="container mx-auto px-4 text-center text-muted-foreground">
              <p className="text-gradient font-bold text-xl mb-2">AniTaro</p>
              <p className="text-sm">Your ultimate anime streaming destination</p>
              <p className="text-xs mt-3 max-w-2xl mx-auto">
                Catalog metadata is provided by AniList. AniTaro uses the unofficial, educational
                Kenjitsu API for playback and does not host or distribute media.
              </p>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}

import { useMemo } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Play, Star, Clock, Calendar, Building2, Users, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import Header from "@/components/layout/Header";
import AnimeCard from "@/components/anime/AnimeCard";
import WatchlistButton from "@/components/anime/WatchlistButton";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SkeletonDetails } from "@/components/ui/skeleton-card";
import { ErrorState } from "@/components/ui/error-state";
import {
  describeKenjitsuError,
  getAniListAnime,
  getAniListCharacters,
  getAniListMappings,
  getAniListRelated,
  getProviderAdapter,
  isStreamingProviderId,
  watchPath,
} from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";
import { getContinueWatchingForAnime } from "@/hooks/useContinueWatching";

const PROVIDER_STORAGE_KEY = "streaming_provider";

function stripHtml(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&mdash;/g, "—")
    .trim();
}

function readPreferredProvider(): string | null {
  try {
    return localStorage.getItem(PROVIDER_STORAGE_KEY);
  } catch {
    return null;
  }
}

export default function AnimeDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const metadataQuery = useQuery({
    queryKey: kenjitsuKeys.anilistDetails(id ?? ""),
    queryFn: ({ signal }) => getAniListAnime(id!, signal),
    enabled: !!id,
    retry: 1,
  });

  const mappingsQuery = useQuery({
    queryKey: kenjitsuKeys.anilistMappings(id ?? ""),
    queryFn: ({ signal }) => getAniListMappings(id!, signal),
    enabled: !!id,
    retry: 1,
    staleTime: 30 * 60 * 1000,
  });

  const mappings = useMemo(() => mappingsQuery.data ?? [], [mappingsQuery.data]);

  const selectedMapping = useMemo(() => {
    const providerParam = searchParams.get("provider");
    const stored = readPreferredProvider();
    return (
      mappings.find((mapping) => mapping.provider === providerParam) ??
      mappings.find((mapping) => mapping.provider === stored) ??
      mappings[0]
    );
  }, [mappings, searchParams]);

  const episodesQuery = useQuery({
    queryKey: kenjitsuKeys.episodes(selectedMapping?.provider ?? "anikoto", selectedMapping?.id ?? ""),
    queryFn: ({ signal }) => getProviderAdapter(selectedMapping!.provider).episodes(selectedMapping!.id, signal),
    enabled: !!selectedMapping,
    retry: 1,
  });

  const charactersQuery = useQuery({
    queryKey: kenjitsuKeys.anilistCharacters(id ?? ""),
    queryFn: ({ signal }) => getAniListCharacters(id!, signal),
    enabled: !!id,
    retry: 0,
    staleTime: 30 * 60 * 1000,
  });

  const relatedQuery = useQuery({
    queryKey: kenjitsuKeys.anilistRelated(id ?? ""),
    queryFn: ({ signal }) => getAniListRelated(id!, signal),
    enabled: !!id,
    retry: 0,
    staleTime: 30 * 60 * 1000,
  });

  const selectProvider = (provider: string) => {
    if (!isStreamingProviderId(provider)) return;
    try {
      localStorage.setItem(PROVIDER_STORAGE_KEY, provider);
    } catch {
      // Storage can be unavailable in private modes; the URL param still works.
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("provider", provider);
      return next;
    });
  };

  if (!id) {
    return <SimpleError message="No anime was selected." />;
  }

  if (metadataQuery.isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="pt-16">
          <SkeletonDetails />
        </div>
      </div>
    );
  }

  if (metadataQuery.error || !metadataQuery.data) {
    return (
      <SimpleError
        title="Anime not found"
        message={
          metadataQuery.error
            ? describeKenjitsuError(metadataQuery.error)
            : "Could not find this anime."
        }
        onRetry={() => metadataQuery.refetch()}
      />
    );
  }

  const metadata = metadataQuery.data;
  const episodes = episodesQuery.data?.episodes ?? [];
  const continueWatching = getContinueWatchingForAnime(id);
  const characters = charactersQuery.data?.characters ?? [];
  const related = relatedQuery.data ?? [];
  const description = stripHtml(metadata.description);
  const alternateTitles = [metadata.moreInfo.romaji, metadata.moreInfo.japanese, ...metadata.moreInfo.synonyms].filter(
    (title, index, list): title is string =>
      Boolean(title) && list.indexOf(title) === index && title !== metadata.name
  );

  const resumeEpisode = continueWatching ?? episodes[0];
  const watchHref = selectedMapping
    ? watchPath(
        { id: metadata.id },
        { episodeId: resumeEpisode?.episodeId, provider: selectedMapping.provider }
      )
    : undefined;

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <div className="relative h-[50vh] overflow-hidden">
        <img
          src={metadata.banner ?? metadata.poster}
          alt={metadata.name}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-background/30" />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-transparent to-transparent" />
      </div>

      <div className="container mx-auto px-4 -mt-48 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col lg:flex-row gap-8"
        >
          <div className="flex-shrink-0">
            <img
              src={metadata.poster}
              alt={metadata.name}
              className="w-48 md:w-64 h-auto rounded-xl shadow-2xl mx-auto lg:mx-0"
            />

            <div className="mt-4 flex gap-2">
              {watchHref ? (
                <Link to={watchHref} className="flex-1">
                  <Button className="w-full gap-2 bg-foreground hover:bg-foreground/90 text-background">
                    <Play className="w-5 h-5 fill-current" />
                    {continueWatching
                      ? `Continue Episode ${continueWatching.episodeNumber}`
                      : episodes.length > 0
                        ? "Watch Now"
                        : "Watch Episode 1"}
                  </Button>
                </Link>
              ) : (
                <Button
                  disabled
                  className="flex-1 gap-2"
                  title={
                    mappingsQuery.isLoading
                      ? "Resolving a streaming source"
                      : "No streaming provider maps to this title"
                  }
                >
                  {mappingsQuery.isLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Play className="w-5 h-5" />
                  )}
                  {mappingsQuery.isLoading ? "Resolving source..." : "Not available"}
                </Button>
              )}
              <WatchlistButton
                animeId={metadata.id}
                animeName={metadata.name}
                animePoster={metadata.poster}
                variant="icon"
              />
            </div>

            {mappings.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium text-muted-foreground mb-2">Streaming source</p>
                <div className="flex flex-wrap gap-2">
                  {mappings.map((mapping) => {
                    const label = getProviderAdapter(mapping.provider).label;
                    const active = mapping.provider === selectedMapping?.provider;
                    return (
                      <Button
                        key={mapping.provider}
                        size="sm"
                        variant={active ? "default" : "outline"}
                        onClick={() => selectProvider(mapping.provider)}
                      >
                        {label}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex-1 space-y-6">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold">{metadata.name}</h1>
              {alternateTitles.length > 0 && (
                <p className="text-lg text-muted-foreground mt-1 line-clamp-1">
                  {alternateTitles.join(" • ")}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {metadata.stats.rating && (
                <div className="flex items-center gap-1 px-3 py-1.5 bg-warning/20 text-warning rounded-full">
                  <Star className="w-4 h-4 fill-current" />
                  <span className="font-semibold">{metadata.stats.rating}</span>
                </div>
              )}
              {metadata.stats.type && (
                <span className="px-3 py-1.5 bg-muted text-muted-foreground rounded-full">
                  {metadata.stats.type}
                </span>
              )}
              {typeof metadata.stats.totalEpisodes === "number" && metadata.stats.totalEpisodes > 0 && (
                <span className="px-3 py-1.5 bg-muted text-muted-foreground rounded-full">
                  {metadata.stats.totalEpisodes} Episodes
                </span>
              )}
              {metadata.stats.status && (
                <span className="px-3 py-1.5 bg-primary/20 text-primary rounded-full font-medium">
                  {metadata.stats.status}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {metadata.moreInfo.aired && (
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="w-4 h-4 text-primary" />
                  <span className="text-muted-foreground">{metadata.moreInfo.aired}</span>
                </div>
              )}
              {metadata.moreInfo.duration && (
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="w-4 h-4 text-primary" />
                  <span className="text-muted-foreground">{metadata.moreInfo.duration}</span>
                </div>
              )}
              {metadata.moreInfo.studio && (
                <div className="flex items-center gap-2 text-sm">
                  <Building2 className="w-4 h-4 text-primary" />
                  <span className="text-muted-foreground">{metadata.moreInfo.studio}</span>
                </div>
              )}
              {metadata.moreInfo.season && (
                <div className="flex items-center gap-2 text-sm">
                  <Users className="w-4 h-4 text-primary" />
                  <span className="text-muted-foreground">
                    {metadata.moreInfo.season}
                    {metadata.stats.year ? ` ${metadata.stats.year}` : ""}
                  </span>
                </div>
              )}
            </div>

            {metadata.moreInfo.genres.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {metadata.moreInfo.genres.map((genre) => (
                  <span
                    key={genre}
                    className="px-3 py-1.5 bg-muted rounded-full text-sm"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}

            {description && (
              <p className="text-muted-foreground leading-relaxed whitespace-pre-line">{description}</p>
            )}
          </div>
        </motion.div>

        <Tabs defaultValue="episodes" className="mt-12">
          <TabsList className="bg-muted/50">
            <TabsTrigger value="episodes">Episodes</TabsTrigger>
            {characters.length > 0 && <TabsTrigger value="characters">Characters</TabsTrigger>}
            <TabsTrigger value="info">More Info</TabsTrigger>
          </TabsList>

          <TabsContent value="episodes" className="mt-6">
            {mappingsQuery.isLoading ? (
              <div className="flex items-center gap-3 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Resolving streaming sources...
              </div>
            ) : mappingsQuery.error ? (
              <p className="text-muted-foreground">{describeKenjitsuError(mappingsQuery.error)}</p>
            ) : !selectedMapping ? (
              <p className="text-muted-foreground">
                No streaming provider currently maps to this AniList title.
              </p>
            ) : episodesQuery.isLoading ? (
              <div className="flex items-center gap-3 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading episodes from {getProviderAdapter(selectedMapping.provider).label}...
              </div>
            ) : episodesQuery.error ? (
              <div className="space-y-2">
                <p className="text-muted-foreground">{describeKenjitsuError(episodesQuery.error)}</p>
                <Button variant="outline" size="sm" onClick={() => episodesQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : episodes.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {episodes.map((episode) => (
                  <Link
                    key={episode.episodeId}
                    to={watchPath(
                      { id: metadata.id },
                      { episodeId: episode.episodeId, provider: selectedMapping.provider }
                    )}
                    className="p-3 bg-card rounded-lg hover:bg-primary/20 transition-colors text-center"
                  >
                    <span className="font-medium">EP {episode.number}</span>
                    {episode.title && episode.title !== `Episode ${episode.number}` && (
                      <p className="text-xs text-muted-foreground line-clamp-1 mt-1">{episode.title}</p>
                    )}
                    <div className="flex items-center justify-center gap-2 mt-1">
                      {episode.hasSub && (
                        <span className="text-xs px-1 py-0.5 bg-primary/20 text-primary rounded">SUB</span>
                      )}
                      {episode.hasDub && (
                        <span className="text-xs px-1 py-0.5 bg-accent/20 text-accent-foreground rounded">DUB</span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">
                {getProviderAdapter(selectedMapping.provider).label} has no episodes for this title.
              </p>
            )}
          </TabsContent>

          {characters.length > 0 && (
            <TabsContent value="characters" className="mt-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {characters.slice(0, 12).map((character, index) => {
                  const voiceActor = character.voiceActors?.[0];
                  return (
                    <div
                      key={`${character.id ?? index}`}
                      className="flex items-center gap-4 p-4 bg-card rounded-xl"
                    >
                      {character.image ? (
                        <img
                          src={character.image}
                          alt={character.name ?? "Character"}
                          className="w-16 h-16 rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-muted" />
                      )}
                      <div className="flex-1">
                        <h4 className="font-medium">{character.name ?? "Unknown"}</h4>
                        <p className="text-sm text-muted-foreground">{character.role ?? ""}</p>
                      </div>
                      {voiceActor && (
                        <>
                          <div className="text-right flex-1">
                            <h4 className="font-medium">{voiceActor.name ?? ""}</h4>
                            <p className="text-sm text-muted-foreground">{voiceActor.language ?? ""}</p>
                          </div>
                          {voiceActor.image && (
                            <img
                              src={voiceActor.image}
                              alt={voiceActor.name ?? "Voice actor"}
                              className="w-16 h-16 rounded-full object-cover"
                            />
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </TabsContent>
          )}

          <TabsContent value="info" className="mt-6">
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InfoRow label="Romanised title" value={metadata.moreInfo.romaji} />
              <InfoRow label="Japanese title" value={metadata.moreInfo.japanese} />
              <InfoRow label="Aired" value={metadata.moreInfo.aired} />
              <InfoRow label="Ended" value={metadata.moreInfo.endDate} />
              <InfoRow label="Season" value={metadata.moreInfo.season} />
              <InfoRow label="Status" value={metadata.moreInfo.status} />
              <InfoRow label="Duration" value={metadata.moreInfo.duration} />
              <InfoRow label="Score" value={metadata.stats.rating} />
              <InfoRow label="Studio" value={metadata.moreInfo.studio} />
              <InfoRow label="Producers" value={metadata.moreInfo.producers.join(", ")} />
              <InfoRow label="Genres" value={metadata.moreInfo.genres.join(", ")} />
              <InfoRow label="Country" value={metadata.moreInfo.country} />
            </dl>
          </TabsContent>
        </Tabs>

        {related.length > 0 && (
          <section className="mt-12 pb-16">
            <h2 className="text-2xl font-bold mb-6">Related Anime</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {related.slice(0, 12).map((anime, index) => (
                <AnimeCard key={anime.id} anime={anime} index={index} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-4 border-b border-border/50 pb-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}

function SimpleError({
  title = "Anime not found",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="pt-16">
        <ErrorState title={title} message={message} onRetry={onRetry} />
      </div>
    </div>
  );
}

import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, Calendar, Clock, Loader2, Play, Star, Users } from "lucide-react";
import Header from "@/components/layout/Header";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SectionHeader } from "@/components/layout/SectionHeader";
import AnimeCard from "@/components/anime/AnimeCard";
import WatchlistButton from "@/components/anime/WatchlistButton";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SkeletonDetails, SkeletonGrid } from "@/components/ui/skeleton-card";
import { ErrorState } from "@/components/ui/error-state";
import { PosterImage } from "@/components/ui/poster-image";
import { cn } from "@/lib/utils";
import { stripHtml } from "@/lib/html";
import { readStorage, writeStorage } from "@/lib/storage";
import {
  describeKenjitsuError,
  getAniListAnime,
  getAniListCharacters,
  getAniListMappings,
  getAniListRelated,
  getProviderAdapter,
  isStreamingProviderId,
  shouldRetryRequest,
  watchPath,
} from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";
import { getContinueWatchingForAnime } from "@/hooks/useContinueWatching";
import { isValidAniListId } from "@/lib/validation";

const PROVIDER_STORAGE_KEY = "streaming_provider";
const TAB_TRIGGER =
  "rounded-none border-b-2 border-transparent px-0 pb-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none";

function pretty(value?: string): string | undefined {
  if (!value) return undefined;
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function Synopsis({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = text.length > 320;

  return (
    <div className="max-w-3xl">
      <p
        className={cn(
          "whitespace-pre-line text-sm leading-relaxed text-muted-foreground",
          !expanded && canExpand && "line-clamp-4"
        )}
      >
        {text}
      </p>
      {canExpand && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="mt-2 text-xs font-medium text-foreground underline underline-offset-4"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-6 border-b border-border/50 py-2.5 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="max-w-[65%] break-words text-right">{value}</dd>
    </div>
  );
}

function DetailsError({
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
      <ErrorState title={title} message={message} onRetry={onRetry} />
      <SiteFooter />
    </div>
  );
}

export default function AnimeDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const animeId = isValidAniListId(id) ? id : null;
  const [searchParams, setSearchParams] = useSearchParams();

  const metadataQuery = useQuery({
    queryKey: kenjitsuKeys.anilistDetails(animeId ?? ""),
    queryFn: ({ signal }) => getAniListAnime(animeId!, signal),
    enabled: !!animeId,
    retry: shouldRetryRequest,
  });

  const mappingsQuery = useQuery({
    queryKey: kenjitsuKeys.anilistMappings(animeId ?? ""),
    queryFn: ({ signal }) => getAniListMappings(animeId!, signal),
    enabled: !!animeId,
    retry: shouldRetryRequest,
    staleTime: 30 * 60 * 1000,
  });

  const mappings = useMemo(() => mappingsQuery.data ?? [], [mappingsQuery.data]);

  const selectedMapping = useMemo(() => {
    const providerParam = searchParams.get("provider");
    const validParam = isStreamingProviderId(providerParam) ? providerParam : undefined;
    const stored = readStorage(PROVIDER_STORAGE_KEY);
    const validStored = isStreamingProviderId(stored) ? stored : undefined;
    return (
      mappings.find((mapping) => mapping.provider === validParam) ??
      mappings.find((mapping) => mapping.provider === validStored) ??
      mappings[0]
    );
  }, [mappings, searchParams]);

  const episodesQuery = useQuery({
    queryKey: kenjitsuKeys.episodes(
      selectedMapping?.provider ?? "anikoto",
      selectedMapping?.id ?? ""
    ),
    queryFn: ({ signal }) =>
      getProviderAdapter(selectedMapping!.provider).episodes(selectedMapping!.id, signal),
    enabled: !!selectedMapping,
    retry: shouldRetryRequest,
  });

  const charactersQuery = useQuery({
    queryKey: kenjitsuKeys.anilistCharacters(animeId ?? ""),
    queryFn: ({ signal }) => getAniListCharacters(animeId!, signal),
    enabled: !!animeId,
    retry: 0,
    staleTime: 30 * 60 * 1000,
  });

  const relatedQuery = useQuery({
    queryKey: kenjitsuKeys.anilistRelated(animeId ?? ""),
    queryFn: ({ signal }) => getAniListRelated(animeId!, signal),
    enabled: !!animeId,
    retry: 0,
    staleTime: 30 * 60 * 1000,
  });

  const continueWatching = useMemo(
    () => (animeId ? getContinueWatchingForAnime(animeId) : null),
    [animeId]
  );

  const selectProvider = (provider: string) => {
    if (!isStreamingProviderId(provider)) return;
    writeStorage(PROVIDER_STORAGE_KEY, provider);
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("provider", provider);
      return next;
    });
  };

  if (!id || !animeId) {
    return <DetailsError message="This title link is not valid. Open a title from the catalog." />;
  }

  if (metadataQuery.isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <SkeletonDetails />
        <SiteFooter />
      </div>
    );
  }

  if (metadataQuery.error || !metadataQuery.data) {
    return (
      <DetailsError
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
  const characters = charactersQuery.data?.characters ?? [];
  const related = relatedQuery.data ?? [];
  const description = stripHtml(metadata.description);
  const alternateTitles = [
    metadata.moreInfo.romaji,
    metadata.moreInfo.japanese,
    ...metadata.moreInfo.synonyms,
  ].filter(
    (title, index, list): title is string =>
      Boolean(title) && list.indexOf(title) === index && title !== metadata.name
  );

  // Never combine an episode ID from one provider with another provider's ID.
  const providerParam = searchParams.get("provider");
  const continueProvider = continueWatching?.provider;
  const canContinue =
    !!continueWatching &&
    (!providerParam || providerParam === continueProvider) &&
    mappings.some((mapping) => mapping.provider === continueProvider);

  const watchProvider = canContinue ? continueProvider : selectedMapping?.provider;
  const watchEpisodeId = canContinue ? continueWatching?.episodeId : episodes[0]?.episodeId;
  const watchHref = watchProvider
    ? watchPath({ id: metadata.id }, { episodeId: watchEpisodeId, provider: watchProvider })
    : undefined;
  const continueLabel =
    canContinue && continueWatching
      ? `Continue episode ${continueWatching.episodeNumber}`
      : "Watch now";

  const metaLine = [
    metadata.stats.type,
    typeof metadata.stats.totalEpisodes === "number" && metadata.stats.totalEpisodes > 0
      ? `${metadata.stats.totalEpisodes} episodes`
      : undefined,
    pretty(metadata.stats.status),
    metadata.stats.year ? String(metadata.stats.year) : undefined,
  ].filter((value): value is string => Boolean(value));

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <div className="relative h-[300px] overflow-hidden md:h-[420px]">
        <PosterImage
          src={metadata.banner ?? metadata.poster}
          alt=""
          loading="eager"
          className="object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-background/90 via-background/30 to-transparent" />
      </div>

      <div className="shell relative -mt-28 pb-16 md:-mt-40">
        <div className="flex flex-col gap-8 md:flex-row md:gap-10">
          <div className="mx-auto w-40 shrink-0 sm:w-48 md:mx-0 md:w-60">
            <div className="aspect-[2/3] overflow-hidden rounded-lg border border-border/70 bg-secondary shadow-2xl">
              <PosterImage src={metadata.poster} alt={metadata.name} loading="eager" />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
              {metadata.name}
            </h1>
            {alternateTitles.length > 0 && (
              <p className="mt-2 line-clamp-1 text-sm text-muted-foreground">
                {alternateTitles.join(" · ")}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
              {metadata.stats.rating && (
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  {metadata.stats.rating}
                  <span className="sr-only">out of 100</span>
                </span>
              )}
              {metaLine.map((item) => (
                <span key={item} className="flex items-center gap-3">
                  <span aria-hidden="true">·</span>
                  {item}
                </span>
              ))}
            </div>

            {metadata.moreInfo.genres.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {metadata.moreInfo.genres.map((genre) => (
                  <span
                    key={genre}
                    className="rounded-full border border-border/70 px-2.5 py-1 text-xs text-muted-foreground"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {watchHref ? (
                <Link to={watchHref} className="sm:w-auto">
                  <Button className="w-full gap-2 sm:w-auto">
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    {continueLabel}
                  </Button>
                </Link>
              ) : (
                <Button
                  disabled
                  className="w-full gap-2 sm:w-auto"
                  title={
                    mappingsQuery.isLoading
                      ? "Finding a streaming source"
                      : "No streaming source maps to this title"
                  }
                >
                  {mappingsQuery.isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4" aria-hidden="true" />
                  )}
                  {mappingsQuery.isLoading ? "Finding source…" : "Not available"}
                </Button>
              )}

              <div className="[&>button]:w-full sm:[&>button]:w-auto">
                <WatchlistButton
                  animeId={metadata.id}
                  animeName={metadata.name}
                  animePoster={metadata.poster}
                />
              </div>
            </div>

            <div className="mt-5">
              <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                Streaming source
              </p>
              {mappingsQuery.isLoading ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Finding sources…
                </p>
              ) : mappings.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {mappings.map((mapping) => (
                    <Button
                      key={mapping.provider}
                      size="sm"
                      variant={mapping.provider === selectedMapping?.provider ? "default" : "outline"}
                      onClick={() => selectProvider(mapping.provider)}
                      aria-pressed={mapping.provider === selectedMapping?.provider}
                    >
                      {getProviderAdapter(mapping.provider).label}
                    </Button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  {mappingsQuery.error
                    ? "Sources could not be checked. Try again in a moment."
                    : "No streaming source maps to this title."}
                </p>
              )}
            </div>

            {description && (
              <div className="mt-6">
                <Synopsis text={description} />
              </div>
            )}

            <dl className="mt-6 grid grid-cols-1 gap-x-8 text-sm sm:grid-cols-2">
              {metadata.moreInfo.aired && (
                <div className="flex items-center gap-2 py-1.5">
                  <Calendar className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <dt className="sr-only">Aired</dt>
                  <dd className="text-muted-foreground">{metadata.moreInfo.aired}</dd>
                </div>
              )}
              {metadata.moreInfo.duration && (
                <div className="flex items-center gap-2 py-1.5">
                  <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <dt className="sr-only">Duration</dt>
                  <dd className="text-muted-foreground">{metadata.moreInfo.duration}</dd>
                </div>
              )}
              {metadata.moreInfo.studio && (
                <div className="flex items-center gap-2 py-1.5">
                  <Building2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <dt className="sr-only">Studio</dt>
                  <dd className="text-muted-foreground">{metadata.moreInfo.studio}</dd>
                </div>
              )}
              {metadata.moreInfo.season && (
                <div className="flex items-center gap-2 py-1.5">
                  <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <dt className="sr-only">Season</dt>
                  <dd className="text-muted-foreground">
                    {pretty(metadata.moreInfo.season)}
                    {metadata.stats.year ? ` ${metadata.stats.year}` : ""}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        <Tabs defaultValue="episodes" className="mt-12">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-6 rounded-none border-b border-border/60 bg-transparent p-0">
            <TabsTrigger value="episodes" className={TAB_TRIGGER}>
              Episodes
              {episodes.length > 0 && (
                <span className="ml-2 text-xs tabular-nums text-muted-foreground">
                  {episodes.length}
                </span>
              )}
            </TabsTrigger>
            {characters.length > 0 && (
              <TabsTrigger value="characters" className={TAB_TRIGGER}>
                Characters
              </TabsTrigger>
            )}
            <TabsTrigger value="info" className={TAB_TRIGGER}>
              More info
            </TabsTrigger>
          </TabsList>

          <TabsContent value="episodes" className="mt-6">
            {mappingsQuery.isLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Resolving streaming sources…
              </p>
            ) : mappingsQuery.error ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {describeKenjitsuError(mappingsQuery.error)}
                </p>
                <Button variant="outline" size="sm" onClick={() => mappingsQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : !selectedMapping ? (
              <p className="text-sm text-muted-foreground">
                No streaming provider currently maps to this title.
              </p>
            ) : episodesQuery.isLoading ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {Array.from({ length: 10 }).map((_, index) => (
                  <div key={index} className="h-[68px] shimmer rounded-md" />
                ))}
              </div>
            ) : episodesQuery.error ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {describeKenjitsuError(episodesQuery.error)}
                </p>
                <Button variant="outline" size="sm" onClick={() => episodesQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : episodes.length > 0 ? (
              <>
                <p className="mb-3 text-xs text-muted-foreground">
                  {episodes.length} episodes on {getProviderAdapter(selectedMapping.provider).label}
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {episodes.map((episode) => (
                    <Link
                      key={episode.episodeId}
                      to={watchPath(
                        { id: metadata.id },
                        { episodeId: episode.episodeId, provider: selectedMapping.provider }
                      )}
                      className="group flex min-h-[68px] flex-col justify-between rounded-md border border-border/60 bg-card/50 p-3 transition-colors hover:border-border hover:bg-secondary/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                          Episode {episode.number}
                        </span>
                        {episode.hasSub && (
                          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                            Sub
                          </span>
                        )}
                      </div>
                      {episode.title &&
                        episode.title !== `Episode ${episode.number}` && (
                          <span className="mt-1 line-clamp-1 text-sm font-medium">
                            {episode.title}
                          </span>
                        )}
                      <span className="mt-2 flex items-center gap-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                        {episode.hasDub && <span>Dub</span>}
                        {episode.isFiller && <span>Filler</span>}
                      </span>
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {getProviderAdapter(selectedMapping.provider).label} has no episodes for this title.
              </p>
            )}
          </TabsContent>

          {characters.length > 0 && (
            <TabsContent value="characters" className="mt-6">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {characters.slice(0, 12).map((character, index) => {
                  const voiceActor = character.voiceActors?.[0];
                  return (
                    <div
                      key={character.id ?? `character-${index}`}
                      className="flex items-center gap-4 rounded-lg border border-border/60 bg-card p-3"
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-secondary">
                        <PosterImage
                          src={character.image}
                          alt={character.name ?? "Character"}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {character.name ?? "Unknown"}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {pretty(character.role) ?? ""}
                        </p>
                      </div>
                      {voiceActor && (
                        <div className="hidden min-w-0 flex-1 text-right sm:block">
                          <p className="truncate text-sm">{voiceActor.name ?? ""}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {voiceActor.language ?? ""}
                          </p>
                        </div>
                      )}
                      {voiceActor?.image && (
                        <div className="hidden h-12 w-12 shrink-0 overflow-hidden rounded-full bg-secondary sm:block">
                          <PosterImage
                            src={voiceActor.image}
                            alt={voiceActor.name ?? "Voice actor"}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </TabsContent>
          )}

          <TabsContent value="info" className="mt-6">
            <dl className="grid grid-cols-1 gap-x-10 md:grid-cols-2">
              <InfoRow label="Romanised title" value={metadata.moreInfo.romaji} />
              <InfoRow label="Japanese title" value={metadata.moreInfo.japanese} />
              <InfoRow label="Aired" value={metadata.moreInfo.aired} />
              <InfoRow label="Ended" value={metadata.moreInfo.endDate} />
              <InfoRow label="Season" value={pretty(metadata.moreInfo.season)} />
              <InfoRow label="Status" value={pretty(metadata.moreInfo.status)} />
              <InfoRow label="Duration" value={metadata.moreInfo.duration} />
              <InfoRow label="Score" value={metadata.stats.rating} />
              <InfoRow label="Studio" value={metadata.moreInfo.studio} />
              <InfoRow label="Producers" value={metadata.moreInfo.producers.join(", ")} />
              <InfoRow label="Genres" value={metadata.moreInfo.genres.join(", ")} />
              <InfoRow label="Country" value={metadata.moreInfo.country} />
            </dl>
          </TabsContent>
        </Tabs>

        {relatedQuery.isLoading && (
          <section className="mt-12">
            <SectionHeader title="Related anime" />
            <SkeletonGrid count={6} />
          </section>
        )}

        {related.length > 0 && (
          <section className="mt-12">
            <SectionHeader title="Related anime" />
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {related.slice(0, 12).map((anime) => (
                <AnimeCard key={anime.id} anime={anime} />
              ))}
            </div>
          </section>
        )}
      </div>

      <SiteFooter />
    </div>
  );
}

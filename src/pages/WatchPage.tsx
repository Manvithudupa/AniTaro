import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Captions,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Loader2,
  Mic,
  Play,
  Radio,
  RefreshCw,
  Search,
  Settings,
  SkipForward,
} from "lucide-react";
import Header from "@/components/layout/Header";
import { SiteFooter } from "@/components/layout/SiteFooter";
import VideoPlayer from "@/components/player/VideoPlayer";
import CommentSection from "@/components/comments/CommentSection";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { PosterImage } from "@/components/ui/poster-image";
import { SkeletonWatch } from "@/components/ui/skeleton-card";
import { cn } from "@/lib/utils";
import { stripHtml } from "@/lib/html";
import { readFlag, readStorage, writeStorage } from "@/lib/storage";
import {
  animePath,
  describeKenjitsuError,
  getAniListAnime,
  getAniListMappings,
  getProviderAdapter,
  isStreamingProviderId,
  resolveSelectedServer,
  shouldRetryRequest,
  type AnimeVersion,
  type Server,
} from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";
import { setContinueWatching } from "@/hooks/useContinueWatching";
import { isValidAniListId, isValidEpisodeId } from "@/lib/validation";

const PROVIDER_STORAGE_KEY = "streaming_provider";
const VERSION_ICONS: Record<AnimeVersion, typeof Captions> = {
  sub: Captions,
  dub: Mic,
  raw: Radio,
};

function SelectorRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export default function WatchPage() {
  const { id } = useParams<{ id: string }>();
  const animeId = isValidAniListId(id) ? id : null;
  const [searchParams, setSearchParams] = useSearchParams();

  const [version, setVersion] = useState<AnimeVersion>("sub");
  const [selectedServer, setSelectedServer] = useState<string | undefined>(undefined);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [episodeSearch, setEpisodeSearch] = useState("");
  const [autoplay, setAutoplay] = useState(() => readFlag("player_autoplay"));
  const [autoSkipIntro, setAutoSkipIntro] = useState(() => readFlag("player_autoskip"));
  const [autoNext, setAutoNext] = useState(() => readFlag("player_autonext"));

  useEffect(() => {
    writeStorage("player_autoplay", String(autoplay));
  }, [autoplay]);
  useEffect(() => {
    writeStorage("player_autoskip", String(autoSkipIntro));
  }, [autoSkipIntro]);
  useEffect(() => {
    writeStorage("player_autonext", String(autoNext));
  }, [autoNext]);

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
    const requestedProvider = searchParams.get("provider");
    const validRequested = isStreamingProviderId(requestedProvider) ? requestedProvider : undefined;
    const stored = readStorage(PROVIDER_STORAGE_KEY);
    const validStored = isStreamingProviderId(stored) ? stored : undefined;
    return (
      mappings.find((mapping) => mapping.provider === validRequested) ??
      mappings.find((mapping) => mapping.provider === validStored) ??
      mappings[0]
    );
  }, [mappings, searchParams]);

  const provider = selectedMapping?.provider;
  const adapter = provider ? getProviderAdapter(provider) : null;

  const episodesQuery = useQuery({
    queryKey: kenjitsuKeys.episodes(provider ?? "anikoto", selectedMapping?.id ?? ""),
    queryFn: ({ signal }) => getProviderAdapter(provider!).episodes(selectedMapping!.id, signal),
    enabled: !!provider && !!selectedMapping,
    retry: shouldRetryRequest,
  });

  const metadata = metadataQuery.data;
  const episodes = useMemo(() => episodesQuery.data?.episodes ?? [], [episodesQuery.data]);

  const episodeParam = searchParams.get("ep");
  const currentEpisode = useMemo(
    () =>
      episodes.find((episode) => episode.episodeId === episodeParam) ?? episodes[0],
    [episodes, episodeParam]
  );

  // Keep the URL in sync with what is actually playing, so refresh and
  // back/forward always restore a valid provider and episode.
  useEffect(() => {
    if (!provider || episodesQuery.isLoading || episodes.length === 0) return;
    const next = new URLSearchParams(searchParams);
    let changed = false;

    if (next.get("provider") !== provider) {
      next.set("provider", provider);
      changed = true;
    }
    if (
      currentEpisode &&
      (!isValidEpisodeId(next.get("ep")) ||
        !episodes.some((episode) => episode.episodeId === next.get("ep")))
    ) {
      next.set("ep", currentEpisode.episodeId);
      changed = true;
    }

    if (changed) setSearchParams(next, { replace: true });
  }, [provider, episodes, currentEpisode, episodesQuery.isLoading, searchParams, setSearchParams]);

  const currentIndex = currentEpisode
    ? episodes.findIndex((episode) => episode.episodeId === currentEpisode.episodeId)
    : -1;

  const serversQuery = useQuery({
    queryKey: kenjitsuKeys.servers(provider ?? "anikoto", currentEpisode?.episodeId ?? ""),
    queryFn: ({ signal }) =>
      getProviderAdapter(provider!).servers!(currentEpisode!.episodeId, signal),
    enabled: !!provider && !!currentEpisode && !!adapter?.servers,
    retry: 0,
  });

  const servers = serversQuery.data;

  const availableVersions = useMemo<AnimeVersion[]>(() => {
    if (!adapter || adapter.versions.length === 0) return [];
    if (servers) {
      return adapter.versions.filter((candidate) => (servers[candidate] ?? []).length > 0);
    }
    return adapter.versions.filter((candidate) => {
      if (candidate === "sub") return currentEpisode?.hasSub !== false;
      if (candidate === "dub") return currentEpisode?.hasDub === true;
      if (candidate === "raw") return currentEpisode?.hasSub === false && currentEpisode?.hasDub === false;
      return false;
    });
  }, [adapter, servers, currentEpisode]);

  const effectiveVersion: AnimeVersion | undefined =
    !adapter || adapter.versions.length === 0
      ? undefined
      : availableVersions.includes(version)
        ? version
        : availableVersions[0];

  const versionServers: Server[] =
    servers && effectiveVersion ? servers[effectiveVersion] ?? [] : [];

  useEffect(() => {
    setSelectedServer((current) => resolveSelectedServer(versionServers, current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servers, effectiveVersion]);

  const sourcesQuery = useQuery({
    queryKey: kenjitsuKeys.sources(
      provider ?? "anikoto",
      currentEpisode?.episodeId ?? "",
      effectiveVersion,
      selectedServer
    ),
    queryFn: ({ signal }) =>
      getProviderAdapter(provider!).sources(
        currentEpisode!.episodeId,
        { version: effectiveVersion, server: selectedServer },
        signal
      ),
    // Wait for the server list so the first source request already uses a server
    // the API returned for this episode.
    enabled: !!provider && !!currentEpisode && (!adapter?.hasServers || serversQuery.isFetched),
    retry: 0,
  });

  useEffect(() => {
    setSourceError(null);
  }, [currentEpisode?.episodeId, effectiveVersion, selectedServer]);

  useEffect(() => {
    if (!animeId || !metadata || !currentEpisode || !provider) return;
    setContinueWatching({
      provider,
      animeId,
      animeName: metadata.name,
      animePoster: metadata.poster,
      episodeId: currentEpisode.episodeId,
      episodeNumber: currentEpisode.number,
      timestamp: Date.now(),
    });
  }, [animeId, metadata, currentEpisode, provider]);

  const selectEpisode = (episodeId: string) => {
    setSourceError(null);
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (provider) next.set("provider", provider);
      next.set("ep", episodeId);
      return next;
    });
    if (window.matchMedia("(max-width: 1023px)").matches) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const changeProvider = (nextProvider: string) => {
    if (!isStreamingProviderId(nextProvider)) return;
    writeStorage(PROVIDER_STORAGE_KEY, nextProvider);
    setSourceError(null);
    setSelectedServer(undefined);
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("provider", nextProvider);
      // Episode IDs belong to a provider, so the old selection is dropped.
      next.delete("ep");
      return next;
    });
  };

  const goToPreviousEpisode = () => {
    if (currentIndex > 0) selectEpisode(episodes[currentIndex - 1].episodeId);
  };

  const goToNextEpisode = () => {
    if (currentIndex >= 0 && currentIndex < episodes.length - 1) {
      selectEpisode(episodes[currentIndex + 1].episodeId);
    }
  };

  const tryAnotherServer = () => {
    const alternative = versionServers.find((server) => server.serverName !== selectedServer);
    setSourceError(null);
    setSelectedServer(alternative ? alternative.serverName : undefined);
  };

  const filteredEpisodes = episodes.filter((episode) => {
    const query = episodeSearch.trim().toLowerCase();
    if (!query) return true;
    return (
      String(episode.number).includes(query) || episode.title?.toLowerCase().includes(query)
    );
  });

  if (!id || !animeId) {
    return <WatchError message="This watch link is not valid. Open a title from the catalog." />;
  }

  if (metadataQuery.isLoading || mappingsQuery.isLoading) {
    return <WatchLoading />;
  }

  if (metadataQuery.error || !metadataQuery.data) {
    return (
      <WatchError
        message={
          metadataQuery.error ? describeKenjitsuError(metadataQuery.error) : "Failed to load anime."
        }
        onRetry={() => metadataQuery.refetch()}
      />
    );
  }

  if (mappingsQuery.error) {
    return (
      <WatchError
        message={describeKenjitsuError(mappingsQuery.error)}
        onRetry={() => mappingsQuery.refetch()}
      />
    );
  }

  if (!selectedMapping || !provider || !adapter) {
    return <WatchError message="No streaming source maps to this title." />;
  }

  if (episodesQuery.isLoading) {
    return <WatchLoading />;
  }

  if (episodesQuery.error) {
    return (
      <WatchError
        message={describeKenjitsuError(episodesQuery.error)}
        onRetry={() => episodesQuery.refetch()}
      />
    );
  }

  const providerLabel = adapter.label;
  const episodeName = currentEpisode
    ? `Episode ${currentEpisode.number || currentIndex + 1}`
    : "No episode";
  const hasSources = (sourcesQuery.data?.sources.length ?? 0) > 0;
  const loadingSources =
    !!currentEpisode &&
    (sourcesQuery.isLoading || (adapter.hasServers && serversQuery.isLoading));
  const synopsis = stripHtml(metadata.description);

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="shell py-6 lg:py-8">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Link to="/" className="shrink-0 hover:text-foreground">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <Link to={animePath({ id: animeId })} className="truncate hover:text-foreground">
            {metadata.name}
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="shrink-0 text-foreground">{episodeName}</span>
        </nav>

        <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            {!currentEpisode ? (
              <PlayerMessage
                icon={AlertTriangle}
                title="No episodes available"
                description={`${providerLabel} has no episodes for this title.`}
                actions={
                                      <Link to={animePath({ id: animeId })}>
                      <Button variant="outline" size="sm">
                        Choose another source
                      </Button>
                    </Link>
                }
              />
            ) : loadingSources ? (
              <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg border border-border/60 bg-card">
                <Loader2 className="h-6 w-6 animate-spin text-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground" role="status">
                  Preparing stream…
                </p>
              </div>
            ) : sourcesQuery.error ? (
              <PlayerMessage
                icon={AlertTriangle}
                title="Source unavailable"
                description={describeKenjitsuError(sourcesQuery.error)}
                actions={
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => sourcesQuery.refetch()}
                      disabled={sourcesQuery.isFetching}
                    >
                      Retry
                    </Button>
                    {selectedServer && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedServer(undefined)}
                      >
                        Use default server
                      </Button>
                    )}
                  </>
                }
              />
            ) : sourcesQuery.data && hasSources ? (
              <>
                <VideoPlayer
                  key={`${currentEpisode.episodeId}:${effectiveVersion ?? "default"}:${selectedServer ?? "default"}`}
                  sources={sourcesQuery.data}
                  autoplay={autoplay}
                  autoSkipIntro={autoSkipIntro}
                  autoNext={autoNext}
                  onEnded={goToNextEpisode}
                  onSourceError={setSourceError}
                />
                {sourceError && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-2 text-sm text-muted-foreground"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {sourceError}
                    </span>
                    <Button variant="outline" size="sm" onClick={tryAnotherServer}>
                      Try another server
                    </Button>
                  </div>
                )}
                {sourcesQuery.data.note && (
                  <p className="text-xs text-muted-foreground">{sourcesQuery.data.note}</p>
                )}
              </>
            ) : (
              <PlayerMessage
                icon={AlertTriangle}
                title="No source for this episode"
                description="Try another server or version, or pick a different streaming source."
                actions={
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => sourcesQuery.refetch()}
                      disabled={sourcesQuery.isFetching}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      Retry
                    </Button>
                    {selectedServer && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedServer(undefined)}
                      >
                        Use default server
                      </Button>
                    )}
                  </>
                }
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="outline"
                onClick={goToPreviousEpisode}
                disabled={currentIndex <= 0}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                {episodeName} of {episodes.length}
              </span>
              <Button
                variant="outline"
                onClick={goToNextEpisode}
                disabled={currentIndex < 0 || currentIndex >= episodes.length - 1}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <section className="rounded-lg border border-border/60 bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium">Playback</h2>
                <span className="text-xs text-muted-foreground">{providerLabel}</span>
              </div>

              {mappings.length > 1 && (
                <SelectorRow label="Source">
                  {mappings.map((mapping) => (
                    <Button
                      key={mapping.provider}
                      variant={mapping.provider === provider ? "default" : "outline"}
                      size="sm"
                      onClick={() => changeProvider(mapping.provider)}
                      aria-pressed={mapping.provider === provider}
                    >
                      {getProviderAdapter(mapping.provider).label}
                    </Button>
                  ))}
                </SelectorRow>
              )}

              {adapter.versions.length > 0 && (
                <SelectorRow label="Version">
                  {serversQuery.isLoading ? (
                    <span className="text-sm text-muted-foreground">Checking versions…</span>
                  ) : availableVersions.length === 0 ? (
                    <span className="text-sm text-muted-foreground">
                      No version returned for this episode.
                    </span>
                  ) : (
                    availableVersions.map((candidate) => {
                      const Icon = VERSION_ICONS[candidate];
                      return (
                        <Button
                          key={candidate}
                          variant={effectiveVersion === candidate ? "default" : "outline"}
                          size="sm"
                          className="gap-1.5 capitalize"
                          onClick={() => setVersion(candidate)}
                          aria-pressed={effectiveVersion === candidate}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                          {candidate}
                        </Button>
                      );
                    })
                  )}
                </SelectorRow>
              )}

              {adapter.hasServers && (
                <SelectorRow label="Server">
                  {serversQuery.isLoading ? (
                    <span className="text-sm text-muted-foreground">Loading servers…</span>
                  ) : serversQuery.error ? (
                    <span className="text-sm text-muted-foreground">
                      Server list unavailable. The provider default will be used.
                    </span>
                  ) : versionServers.length === 0 ? (
                    <span className="text-sm text-muted-foreground">
                      No servers for this version.
                    </span>
                  ) : (
                    versionServers.map((server) => (
                      <Button
                        key={`${server.serverId}-${server.serverName}`}
                        variant={selectedServer === server.serverName ? "default" : "outline"}
                        size="sm"
                        onClick={() => setSelectedServer(server.serverName)}
                        aria-pressed={selectedServer === server.serverName}
                      >
                        {server.serverName}
                      </Button>
                    ))
                  )}
                </SelectorRow>
              )}
            </section>

            <section className="rounded-lg border border-border/60 bg-card p-4">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <h2 className="text-sm font-medium">Player settings</h2>
              </div>
              <div className="mt-3 grid gap-4 sm:grid-cols-3">
                <div className="flex min-h-11 items-center justify-between gap-3 sm:flex-col sm:items-start">
                  <Label htmlFor="autoplay" className="flex items-center gap-2 text-sm">
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Autoplay
                  </Label>
                  <Switch id="autoplay" checked={autoplay} onCheckedChange={setAutoplay} />
                </div>
                <div className="flex min-h-11 items-center justify-between gap-3 sm:flex-col sm:items-start">
                  <Label htmlFor="autoskip" className="flex items-center gap-2 text-sm">
                    <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                    Skip intro
                  </Label>
                  <Switch
                    id="autoskip"
                    checked={autoSkipIntro}
                    onCheckedChange={setAutoSkipIntro}
                  />
                </div>
                <div className="flex min-h-11 items-center justify-between gap-3 sm:flex-col sm:items-start">
                  <Label htmlFor="autonext" className="flex items-center gap-2 text-sm">
                    <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                    Auto next
                  </Label>
                  <Switch id="autonext" checked={autoNext} onCheckedChange={setAutoNext} />
                </div>
              </div>
            </section>
          </div>

          <aside className="min-w-0 lg:sticky lg:top-20">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">Episodes</h2>
              <span className="text-xs tabular-nums text-muted-foreground">
                {episodes.length}
              </span>
            </div>
            <div className="overflow-hidden rounded-lg border border-border/60 bg-card">
              <div className="border-b border-border/60 p-2">
                <div className="relative">
                  <Search
                    className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <label htmlFor="episode-search" className="sr-only">
                    Search episodes
                  </label>
                  <Input
                    id="episode-search"
                    type="text"
                    placeholder="Search episodes"
                    value={episodeSearch}
                    onChange={(event) => setEpisodeSearch(event.target.value)}
                    className="h-10 pl-9"
                  />
                </div>
              </div>
              <div className="max-h-[420px] overflow-y-auto p-1.5 lg:max-h-[calc(100vh-13rem)]">
                {filteredEpisodes.length === 0 ? (
                  <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                    No episodes match.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {filteredEpisodes.map((episode) => {
                      const active = currentEpisode?.episodeId === episode.episodeId;
                      return (
                        <button
                          key={episode.episodeId}
                          type="button"
                          onClick={() => selectEpisode(episode.episodeId)}
                          aria-current={active ? "true" : undefined}
                          className={cn(
                            "flex min-h-[52px] w-full flex-col justify-center rounded-md border px-3 py-2 text-left transition-colors",
                            active
                              ? "border-border bg-secondary"
                              : "border-transparent hover:bg-secondary/60"
                          )}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium">Episode {episode.number}</span>
                            <span className="flex items-center gap-1.5">
                              {episode.hasSub && (
                                <Captions
                                  className="h-3.5 w-3.5 text-muted-foreground"
                                  aria-label="Subtitled"
                                />
                              )}
                              {episode.hasDub && (
                                <Mic
                                  className="h-3.5 w-3.5 text-muted-foreground"
                                  aria-label="Dubbed"
                                />
                              )}
                            </span>
                          </span>
                          {episode.title && episode.title !== `Episode ${episode.number}` && (
                            <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                              {episode.title}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-8 lg:col-start-1 lg:row-start-2">
            <section className="rounded-lg border border-border/60 bg-card p-4">
              <div className="flex gap-4">
                <div className="h-28 w-[76px] shrink-0 overflow-hidden rounded border border-border/60 bg-secondary">
                  <PosterImage src={metadata.poster} alt={metadata.name} />
                </div>
                <div className="min-w-0">
                  <h1 className="text-lg font-semibold leading-tight">{metadata.name}</h1>
                  {synopsis && (
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                      {synopsis}
                    </p>
                  )}
                  <Link
                    to={animePath({ id: animeId })}
                    className="mt-3 inline-flex items-center gap-1 text-sm text-foreground hover:underline"
                  >
                    Details
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </section>

            {currentEpisode ? (
              <CommentSection
                episodeId={currentEpisode.episodeId}
                animeId={animeId}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Comments open once an episode is available.
              </p>
            )}
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

function PlayerMessage({
  icon: Icon,
  title,
  description,
  actions,
}: {
  icon: typeof AlertTriangle;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg border border-border/60 bg-card px-6 text-center">
      <Icon className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="mt-1 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}

function WatchError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <ErrorState message={message} onRetry={onRetry} />
      <SiteFooter />
    </div>
  );
}

function WatchLoading() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <SkeletonWatch />
    </div>
  );
}

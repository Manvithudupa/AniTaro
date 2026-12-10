import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Captions,
  Mic,
  Radio,
  Settings,
  Search,
  Play,
  SkipForward,
  FastForward,
  AlertTriangle,
} from "lucide-react";
import { motion } from "framer-motion";
import Header from "@/components/layout/Header";
import VideoPlayer from "@/components/player/VideoPlayer";
import CommentSection from "@/components/comments/CommentSection";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  animePath,
  describeKenjitsuError,
  getAniListAnime,
  getAniListMappings,
  getProviderAdapter,
  isStreamingProviderId,
  resolveSelectedServer,
  type AnimeVersion,
  type Server,
} from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";
import { setContinueWatching } from "@/hooks/useContinueWatching";

const VERSION_ICONS: Record<AnimeVersion, typeof Captions> = {
  sub: Captions,
  dub: Mic,
  raw: Radio,
};

const PROVIDER_STORAGE_KEY = "streaming_provider";

function readPreferredProvider(): string | null {
  try {
    return localStorage.getItem(PROVIDER_STORAGE_KEY);
  } catch {
    return null;
  }
}

export default function WatchPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [version, setVersion] = useState<AnimeVersion>("sub");
  const [selectedServer, setSelectedServer] = useState<string | undefined>(undefined);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [episodeSearch, setEpisodeSearch] = useState("");
  const playerRef = useRef<HTMLDivElement>(null);
  const [playerHeight, setPlayerHeight] = useState<number | null>(null);
  const [autoplay, setAutoplay] = useState(() => localStorage.getItem("player_autoplay") === "true");
  const [autoSkipIntro, setAutoSkipIntro] = useState(() => localStorage.getItem("player_autoskip") === "true");
  const [autoNext, setAutoNext] = useState(() => localStorage.getItem("player_autonext") === "true");

  useEffect(() => {
    localStorage.setItem("player_autoplay", String(autoplay));
  }, [autoplay]);
  useEffect(() => {
    localStorage.setItem("player_autoskip", String(autoSkipIntro));
  }, [autoSkipIntro]);
  useEffect(() => {
    localStorage.setItem("player_autonext", String(autoNext));
  }, [autoNext]);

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

  const provider = selectedMapping?.provider;
  const adapter = provider ? getProviderAdapter(provider) : null;

  const episodesQuery = useQuery({
    queryKey: kenjitsuKeys.episodes(provider ?? "anikoto", selectedMapping?.id ?? ""),
    queryFn: ({ signal }) => getProviderAdapter(provider!).episodes(selectedMapping!.id, signal),
    enabled: !!provider && !!selectedMapping,
    retry: 1,
  });

  const metadata = metadataQuery.data;
  const episodes = useMemo(() => episodesQuery.data?.episodes ?? [], [episodesQuery.data]);

  const episodeParam = searchParams.get("ep");
  const currentEpisode = useMemo(
    () => episodes.find((episode) => episode.episodeId === episodeParam) ?? episodes[0],
    [episodes, episodeParam]
  );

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

  const effectiveVersion: AnimeVersion | undefined = !adapter || adapter.versions.length === 0
    ? undefined
    : availableVersions.includes(version)
      ? version
      : availableVersions[0];

  const versionServers: Server[] = servers && effectiveVersion ? servers[effectiveVersion] ?? [] : [];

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
    // Wait for the servers request to settle before requesting sources so the
    // first source request already uses the server the API returned.
    enabled: !!provider && !!currentEpisode && (!adapter?.hasServers || serversQuery.isFetched),
    retry: 0,
  });

  useEffect(() => {
    setSourceError(null);
  }, [currentEpisode?.episodeId, effectiveVersion, selectedServer]);

  // Persist progress keyed by AniList id; the provider is stored alongside it.
  useEffect(() => {
    if (!id || !metadata || !currentEpisode || !provider) return;
    setContinueWatching({
      provider,
      animeId: id,
      animeName: metadata.name,
      animePoster: metadata.poster,
      episodeId: currentEpisode.episodeId,
      episodeNumber: currentEpisode.number,
      timestamp: Date.now(),
    });
  }, [id, metadata, currentEpisode, provider]);

  const selectEpisode = (episodeId: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (provider) next.set("provider", provider);
      next.set("ep", episodeId);
      return next;
    });
  };

  const changeProvider = (nextProvider: string) => {
    if (!isStreamingProviderId(nextProvider)) return;
    try {
      localStorage.setItem(PROVIDER_STORAGE_KEY, nextProvider);
    } catch {
      // Storage can be unavailable in private modes; the URL param still works.
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("provider", nextProvider);
      // Episode IDs are provider-specific, so the old selection must be dropped.
      next.delete("ep");
      return next;
    });
  };

  const currentIndex = currentEpisode
    ? episodes.findIndex((episode) => episode.episodeId === currentEpisode.episodeId)
    : -1;

  const goToPreviousEpisode = () => {
    if (currentIndex > 0) selectEpisode(episodes[currentIndex - 1].episodeId);
  };

  const goToNextEpisode = () => {
    if (currentIndex >= 0 && currentIndex < episodes.length - 1) {
      selectEpisode(episodes[currentIndex + 1].episodeId);
    }
  };

  useEffect(() => {
    if (!playerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setPlayerHeight(entry.contentRect.height);
    });
    observer.observe(playerRef.current);
    return () => observer.disconnect();
  }, [sourcesQuery.isLoading, sourcesQuery.data]);

  const filteredEpisodes = episodes.filter((episode) => {
    if (!episodeSearch.trim()) return true;
    const query = episodeSearch.trim().toLowerCase();
    return String(episode.number).includes(query) || episode.title?.toLowerCase().includes(query);
  });

  if (!id) {
    return <WatchError message="No anime was selected." />;
  }

  if (metadataQuery.isLoading || mappingsQuery.isLoading) {
    return <WatchSkeleton />;
  }

  if (metadataQuery.error || !metadataQuery.data) {
    return (
      <WatchError
        message={metadataQuery.error ? describeKenjitsuError(metadataQuery.error) : "Failed to load anime."}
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
    return (
      <WatchError message="No streaming provider currently maps to this AniList title." />
    );
  }

  if (episodesQuery.isLoading) {
    return <WatchSkeleton />;
  }

  if (episodesQuery.error) {
    return (
      <WatchError
        message={describeKenjitsuError(episodesQuery.error)}
        onRetry={() => episodesQuery.refetch()}
      />
    );
  }

  // Stored as the plain AniList ID so notification links (/watch/:id) stay valid.
  const commentAnimeId = id;
  const providerLabel = adapter.label;

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="pt-20 pb-16">
        <div className="container mx-auto px-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
            <Link to="/" className="hover:text-primary">
              Home
            </Link>
            <ChevronRight className="w-4 h-4" />
            <Link to={animePath({ id })} className="hover:text-primary line-clamp-1">
              {metadata.name}
            </Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-foreground">
              {currentEpisode ? `Episode ${currentEpisode.number}` : "No episodes"}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-8">
            <div className="lg:col-span-2 space-y-4">
              <div ref={playerRef}>
                {!currentEpisode ? (
                  <div className="aspect-video bg-muted rounded-xl flex items-center justify-center">
                    <p className="text-muted-foreground">No episodes are available for this title.</p>
                  </div>
                ) : sourcesQuery.isLoading || (adapter.hasServers && serversQuery.isLoading) ? (
                  <div className="aspect-video bg-muted rounded-xl flex items-center justify-center">
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                      <p className="text-muted-foreground">Loading video...</p>
                    </div>
                  </div>
                ) : sourcesQuery.error ? (
                  <div className="aspect-video bg-muted rounded-xl flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <AlertTriangle className="w-8 h-8 text-warning" />
                    <p className="text-muted-foreground">{describeKenjitsuError(sourcesQuery.error)}</p>
                    <Button variant="outline" size="sm" onClick={() => sourcesQuery.refetch()}>
                      Retry source
                    </Button>
                  </div>
                ) : sourcesQuery.data && sourcesQuery.data.sources.length > 0 ? (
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
                      <p className="text-sm text-warning flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4" />
                        {sourceError}
                      </p>
                    )}
                    {sourcesQuery.data.note && (
                      <p className="text-xs text-muted-foreground">{sourcesQuery.data.note}</p>
                    )}
                  </>
                ) : (
                  <div className="aspect-video bg-muted rounded-xl flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <p className="text-muted-foreground">No sources available for this episode.</p>
                    <p className="text-xs text-muted-foreground">
                      Try another server, version or streaming source below.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <Button variant="outline" onClick={goToPreviousEpisode} disabled={currentIndex <= 0}>
                  <ChevronLeft className="w-4 h-4 mr-1" />
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Episode {currentEpisode?.number ?? 0} of {episodes.length}
                </span>
                <Button
                  variant="outline"
                  onClick={goToNextEpisode}
                  disabled={currentIndex < 0 || currentIndex >= episodes.length - 1}
                >
                  Next
                  <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              </div>

              <div className="p-4 bg-card rounded-xl space-y-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">Streaming source:</span>
                  <span className="text-sm text-muted-foreground">{providerLabel}</span>
                </div>

                {mappings.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-muted-foreground">Change:</span>
                    {mappings.map((mapping) => (
                      <Button
                        key={mapping.provider}
                        variant={mapping.provider === provider ? "default" : "outline"}
                        size="sm"
                        onClick={() => changeProvider(mapping.provider)}
                      >
                        {getProviderAdapter(mapping.provider).label}
                      </Button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2 flex-wrap">
                  <Settings className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Version:</span>
                  {adapter.versions.length === 0 ? (
                    <span className="text-sm text-muted-foreground">
                      This provider serves a single version.
                    </span>
                  ) : availableVersions.length === 0 ? (
                    <span className="text-sm text-muted-foreground">Loading versions...</span>
                  ) : (
                    availableVersions.map((candidate) => {
                      const Icon = VERSION_ICONS[candidate];
                      return (
                        <Button
                          key={candidate}
                          variant={effectiveVersion === candidate ? "default" : "outline"}
                          size="sm"
                          onClick={() => setVersion(candidate)}
                          className="gap-1 capitalize"
                        >
                          <Icon className="w-4 h-4" />
                          {candidate}
                        </Button>
                      );
                    })
                  )}
                </div>

                {adapter.hasServers && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-muted-foreground">Server:</span>
                    {serversQuery.isLoading ? (
                      <span className="text-sm text-muted-foreground">Loading servers...</span>
                    ) : serversQuery.error ? (
                      <span className="text-sm text-muted-foreground">
                        Servers unavailable — using the provider default.
                      </span>
                    ) : versionServers.length === 0 ? (
                      <span className="text-sm text-muted-foreground">No servers returned for this version.</span>
                    ) : (
                      versionServers.map((server) => (
                        <Button
                          key={`${server.serverId}-${server.serverName}`}
                          variant={selectedServer === server.serverName ? "default" : "outline"}
                          size="sm"
                          onClick={() => setSelectedServer(server.serverName)}
                        >
                          {server.serverName}
                        </Button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className="p-4 bg-card rounded-xl space-y-3">
                <div className="flex items-center gap-2 mb-2">
                  <Settings className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Player Settings</span>
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-3">
                  <div className="flex items-center gap-2">
                    <Switch id="autoplay" checked={autoplay} onCheckedChange={setAutoplay} />
                    <Label htmlFor="autoplay" className="text-sm flex items-center gap-1.5 cursor-pointer">
                      <Play className="w-3.5 h-3.5" /> Autoplay
                    </Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id="autoskip" checked={autoSkipIntro} onCheckedChange={setAutoSkipIntro} />
                    <Label htmlFor="autoskip" className="text-sm flex items-center gap-1.5 cursor-pointer">
                      <FastForward className="w-3.5 h-3.5" /> Auto Skip Intro
                    </Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id="autonext" checked={autoNext} onCheckedChange={setAutoNext} />
                    <Label htmlFor="autonext" className="text-sm flex items-center gap-1.5 cursor-pointer">
                      <SkipForward className="w-3.5 h-3.5" /> Auto Next
                    </Label>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-card rounded-xl">
                <div className="flex gap-4">
                  <img
                    src={metadata.poster}
                    alt={metadata.name}
                    className="w-24 h-32 object-cover rounded-lg"
                  />
                  <div>
                    <h1 className="text-xl font-bold">{metadata.name}</h1>
                    <p className="text-sm text-muted-foreground line-clamp-3 mt-2">
                      {metadata.description.replace(/<[^>]*>/g, "")}
                    </p>
                    <Link
                      to={animePath({ id })}
                      className="text-sm text-primary hover:underline mt-2 inline-block"
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              </div>

              <CommentSection episodeId={currentEpisode?.episodeId ?? ""} animeId={commentAnimeId} />
            </div>

            <div className="lg:col-span-1">
              <div className="sticky top-24">
                <h2 className="text-xl font-bold mb-4">Episodes</h2>
                <div
                  className="bg-card rounded-xl flex flex-col"
                  style={playerHeight && window.innerWidth >= 1024 ? { height: `${playerHeight}px` } : { maxHeight: "500px" }}
                >
                  <div className="p-3 border-b border-border/50">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        type="text"
                        placeholder="Search episode..."
                        value={episodeSearch}
                        onChange={(event) => setEpisodeSearch(event.target.value)}
                        className="pl-9 bg-muted/50 border-border/50 h-9"
                      />
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 space-y-2">
                    {filteredEpisodes.map((episode) => (
                      <motion.button
                        key={episode.episodeId}
                        onClick={() => selectEpisode(episode.episodeId)}
                        className={`w-full text-left p-3 rounded-lg transition-colors ${
                          currentEpisode?.episodeId === episode.episodeId
                            ? "bg-primary/20 text-primary border border-primary/50"
                            : "hover:bg-muted"
                        }`}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Episode {episode.number}</span>
                          <div className="flex items-center gap-1.5">
                            {episode.hasSub && <Captions className="w-3.5 h-3.5 text-primary" />}
                            {episode.hasDub && <Mic className="w-3.5 h-3.5 text-secondary" />}
                          </div>
                        </div>
                        {episode.title && episode.title !== `Episode ${episode.number}` && (
                          <p className="text-sm text-muted-foreground line-clamp-1 mt-1">{episode.title}</p>
                        )}
                      </motion.button>
                    ))}
                    {filteredEpisodes.length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-4">No episodes found</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function WatchError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="pt-16">
        <ErrorState message={message} onRetry={onRetry} />
      </div>
    </div>
  );
}

function WatchSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="pt-20">
        <div className="container mx-auto px-4 py-4 animate-fade-in">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-4 w-12 shimmer rounded" />
            <div className="h-4 w-4 shimmer rounded" />
            <div className="h-4 w-32 shimmer rounded" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-8">
            <div className="lg:col-span-2 space-y-4">
              <div className="aspect-video shimmer rounded-xl" />
              <div className="flex justify-between">
                <div className="h-10 w-28 shimmer rounded-lg" />
                <div className="h-5 w-24 shimmer rounded self-center" />
                <div className="h-10 w-28 shimmer rounded-lg" />
              </div>
              <div className="p-4 bg-card rounded-xl space-y-3">
                <div className="h-5 w-20 shimmer rounded" />
                <div className="flex gap-2">
                  <div className="h-8 w-16 shimmer rounded-lg" />
                  <div className="h-8 w-16 shimmer rounded-lg" />
                </div>
              </div>
            </div>
            <div className="lg:col-span-1">
              <div className="h-7 w-24 shimmer rounded-lg mb-4" />
              <div className="bg-card rounded-xl p-3 space-y-2">
                <div className="h-10 shimmer rounded-lg" />
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="h-12 shimmer rounded-lg" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

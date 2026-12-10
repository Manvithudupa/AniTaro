import { kenjitsuRequest, pathSegment, type StreamingProviderId } from "./client";
import { normalizeEpisode, normalizeServers, normalizeSources } from "./normalize";
import type {
  AnikotoServer,
  AnimeVersion,
  EpisodeData,
  ServersData,
  SourcesData,
  StreamingDetailsResponse,
  StreamingEpisode,
  StreamingSourcesResponse,
} from "./types";
import { getAnikotoEpisodes, getAnikotoServers, getAnikotoSources } from "./anikoto";

/**
 * Streaming adapters.
 *
 * Every adapter receives the anime ID that the AniList mappings endpoint
 * returned for *that* provider. IDs, episode IDs, servers and language values
 * are provider-specific and must never be reused across providers.
 */

export interface ProviderAdapter {
  id: StreamingProviderId;
  label: string;
  /**
   * Versions the provider documents on its sources endpoint. An empty list
   * means the provider exposes no version parameter at all.
   */
  versions: AnimeVersion[];
  /** Whether the provider exposes a servers endpoint the sources endpoint honours. */
  hasServers: boolean;
  /** Provider episodes for a provider-specific anime ID. */
  episodes(id: string, signal?: AbortSignal): Promise<EpisodeData>;
  sources(
    episodeId: string,
    options: { version?: AnimeVersion; server?: string },
    signal?: AbortSignal
  ): Promise<SourcesData>;
  servers?(episodeId: string, signal?: AbortSignal): Promise<ServersData>;
}

function makeSourcesFetcher(
  provider: StreamingProviderId,
  path: (episodeId: string) => string,
  versionParam: boolean
) {
  return async (
    episodeId: string,
    options: { version?: AnimeVersion },
    signal?: AbortSignal
  ): Promise<SourcesData> => {
    const raw = await kenjitsuRequest<StreamingSourcesResponse>(path(episodeId), {
      query: versionParam ? { version: options.version } : undefined,
      signal,
    });
    return normalizeSources(provider, raw);
  };
}

async function episodesFromDetails(
  provider: StreamingProviderId,
  path: string,
  signal?: AbortSignal
): Promise<EpisodeData> {
  const raw = await kenjitsuRequest<StreamingDetailsResponse>(path, { signal });
  const episodes = (raw.providerEpisodes ?? []).map((episode) => normalizeEpisode(episode));
  return { provider, totalEpisodes: episodes.length, episodes };
}

const animeHeaven: ProviderAdapter = {
  id: "animeheaven",
  label: "AnimeHeaven",
  // `sources/:episodeId` documents no version or server parameter.
  versions: [],
  hasServers: false,
  async episodes(id, signal) {
    // There is no `/animeheaven/anime/:id/episodes` route; episodes ship with info.
    return episodesFromDetails("animeheaven", `/api/animeheaven/anime/${pathSegment(id)}`, signal);
  },
  sources: makeSourcesFetcher(
    "animeheaven",
    (episodeId) => `/api/animeheaven/sources/${pathSegment(episodeId)}`,
    false
  ),
};

const anipm: ProviderAdapter = {
  id: "anipm",
  label: "Anipm",
  // `sources?version=` documents 'sub' | 'dub' only.
  versions: ["sub", "dub"],
  hasServers: false,
  async episodes(id, signal) {
    const raw = await kenjitsuRequest<{ data?: StreamingEpisode[] }>(
      `/api/anipm/anime/${pathSegment(id)}/episodes`,
      { signal }
    );
    const episodes = (raw.data ?? []).map((episode) => normalizeEpisode(episode));
    return { provider: "anipm", totalEpisodes: episodes.length, episodes };
  },
  sources: makeSourcesFetcher(
    "anipm",
    (episodeId) => `/api/anipm/sources/${pathSegment(episodeId)}`,
    true
  ),
};

const anizone: ProviderAdapter = {
  id: "anizone",
  label: "Anizone",
  // `sources/:episodeId` documents no query parameters.
  versions: [],
  hasServers: false,
  async episodes(id, signal) {
    return episodesFromDetails("anizone", `/api/anizone/anime/${pathSegment(id)}`, signal);
  },
  sources: makeSourcesFetcher(
    "anizone",
    (episodeId) => `/api/anizone/sources/${pathSegment(episodeId)}`,
    false
  ),
};

const kickAssAnime: ProviderAdapter = {
  id: "kaa",
  label: "KickAssAnime",
  // `sources/:episodeId` has no version or server parameter; the API picks
  // vidstreaming itself and falls back to the first available server.
  versions: [],
  hasServers: false,
  async episodes(id, signal) {
    return episodesFromDetails("kaa", `/api/kaa/anime/${pathSegment(id)}`, signal);
  },
  async servers(episodeId, signal) {
    const raw = await kenjitsuRequest<{ data?: AnikotoServer[] }>(
      `/api/kaa/episode/${pathSegment(episodeId)}/servers`,
      { signal }
    );
    return {
      provider: "kaa",
      sub: normalizeServers(raw.data),
      dub: [],
      raw: [],
      episodeId,
    };
  },
  sources: makeSourcesFetcher(
    "kaa",
    (episodeId) => `/api/kaa/sources/${pathSegment(episodeId)}`,
    false
  ),
};

export const PROVIDER_ADAPTERS: Record<StreamingProviderId, ProviderAdapter> = {
  anikoto: {
    id: "anikoto",
    label: "Anikoto",
    versions: ["sub", "dub", "raw"],
    hasServers: true,
    episodes: getAnikotoEpisodes,
    sources: getAnikotoSources,
    servers: getAnikotoServers,
  },
  animeheaven: animeHeaven,
  anipm,
  anizone,
  kaa: kickAssAnime,
};

export function isStreamingProviderId(value: string | null | undefined): value is StreamingProviderId {
  return !!value && value in PROVIDER_ADAPTERS;
}

export function getProviderAdapter(provider: StreamingProviderId): ProviderAdapter {
  return PROVIDER_ADAPTERS[provider];
}

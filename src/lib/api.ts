/**
 * Public API surface used by the UI.
 *
 * Catalog data comes exclusively from AniList. Streaming episodes, servers and
 * sources come from the provider that the AniList mappings endpoint resolves,
 * using that provider's own ID.
 */

export {
  ANILIST_SEASONS,
  ANILIST_TOP_CATEGORIES,
  formatSeasonLabel,
  getAniListAiringSchedule,
  getAniListAnime,
  getAniListCharacters,
  getAniListHome,
  getAniListMapping,
  getAniListMappings,
  getAniListRelated,
  getAniListSeason,
  getAniListTop,
  getCurrentAniListSeason,
  isAniListSeason,
  isAniListTopCategory,
  searchAniList,
  STREAMING_PROVIDER_PREFERENCE,
  toAniListMappingProvider,
  toScheduleDate,
  type AniListMappingProvider,
  type AniListSeason,
  type AniListTopCategory,
} from "./kenjitsu/anilist";

export {
  describeKenjitsuError,
  getKenjitsuBaseUrl,
  isAbortError,
  isKenjitsuError,
  KenjitsuError,
  shouldRetryRequest,
  type StreamingProviderId,
} from "./kenjitsu/client";

export {
  getProviderAdapter,
  isStreamingProviderId,
  PROVIDER_ADAPTERS,
  type ProviderAdapter,
} from "./kenjitsu/providers";

export {
  ANIKOTO_SOURCE_SERVERS,
  ANIKOTO_VERSIONS,
} from "./kenjitsu/anikoto";

export {
  animePath,
  resolveSelectedServer,
  selectPlayableSource,
  watchPath,
} from "./kenjitsu/normalize";

export type {
  Anime,
  AnimeMetadata,
  AnimeVersion,
  Episode,
  EpisodeData,
  HomeData,
  PageInfo,
  Paginated,
  ProviderMapping,
  Server,
  ServersData,
  Source,
  SourcesData,
  SpotlightAnime,
  Subtitle,
} from "./kenjitsu/types";

/** Convenience alias kept for the watch page. */
export type { AnimeVersion as Version } from "./kenjitsu/types";

/** Parses a `?page=` value into a positive integer (1 by default). */
export function parsePage(value: string | null | undefined): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/**
 * Optional stream proxy.
 *
 * Kenjitsu's sources are directly CORS-enabled in practice, so no proxy domain
 * is hard-coded (and no public proxy is used). A deployment that needs to force
 * streams through its own same-origin proxy can set VITE_STREAM_PROXY_URL.
 */
export function getStreamUrl(url: string): string {
  const proxy = typeof import.meta !== "undefined" ? (import.meta.env?.VITE_STREAM_PROXY_URL as string | undefined) : undefined;
  if (!proxy) return url;
  const trimmed = proxy.trim();
  if (!trimmed) return url;
  return `${trimmed}${encodeURIComponent(url)}`;
}

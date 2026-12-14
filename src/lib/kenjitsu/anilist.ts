import { firstString, isAbortError, isKenjitsuError, kenjitsuRequest, normalizePagination, pathSegment, toFiniteNumber, type StreamingProviderId } from "./client";
import type {
  AniListCharactersResponse,
  AniListCharactersResult,
  AniListListResponse,
  AniListMappingResponse,
  AniListMedia,
  Anime,
  AnimeMetadata,
  HomeData,
  HomeSectionKey,
  Paginated,
  ProviderMapping,
  SpotlightAnime,
} from "./types";

/**
 * AniList is the only catalog source.
 *
 * Every list, search result and route ID is an AniList ID. Streaming IDs are
 * resolved through `/api/anilist/anime/:id/mappings?provider=` and are used
 * exclusively with that provider's own adapter.
 */

export const ANILIST_TOP_CATEGORIES = ["airing", "trending", "popular", "upcoming", "rating"] as const;
export type AniListTopCategory = (typeof ANILIST_TOP_CATEGORIES)[number];

export const ANILIST_SEASONS = ["WINTER", "SPRING", "SUMMER", "FALL"] as const;
export type AniListSeason = (typeof ANILIST_SEASONS)[number];

export type AniListMappingProvider = "anikoto" | "anizone" | "animeheaven" | "kitsu" | "anipm" | "kickassanime";

/** Order used when no provider has been chosen yet. */
export const STREAMING_PROVIDER_PREFERENCE: StreamingProviderId[] = [
  "anikoto",
  "kaa",
  "anizone",
  "animeheaven",
  "anipm",
];

export function toAniListMappingProvider(provider: StreamingProviderId): AniListMappingProvider {
  return provider === "kaa" ? "kickassanime" : provider;
}

export function isAniListTopCategory(value: string | null | undefined): value is AniListTopCategory {
  return !!value && (ANILIST_TOP_CATEGORIES as readonly string[]).includes(value.toLowerCase());
}

export function isAniListSeason(value: string | null | undefined): value is AniListSeason {
  return !!value && (ANILIST_SEASONS as readonly string[]).includes(value.toUpperCase());
}

export function getCurrentAniListSeason(date = new Date()): { season: AniListSeason; year: number } {
  const month = date.getMonth();
  const season: AniListSeason = month < 3 ? "WINTER" : month < 6 ? "SPRING" : month < 9 ? "SUMMER" : "FALL";
  return { season, year: date.getFullYear() };
}

export function formatSeasonLabel(season: AniListSeason, year: number): string {
  return `${season.charAt(0)}${season.slice(1).toLowerCase()} ${year}`;
}

/** `YYYY-MM-DD` in the viewer's local timezone. */
export function toScheduleDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function anilistTitle(media: AniListMedia): string {
  return media.title?.english || media.title?.romaji || media.title?.native || "Unknown title";
}

function anilistPoster(media: AniListMedia): string {
  if (typeof media.image === "string" && media.image) return media.image;
  if (typeof media.coverImage === "string") return media.coverImage;
  return media.coverImage?.image ?? "";
}

function anilistBanner(media: AniListMedia): string | undefined {
  return firstString(media.bannerImage, typeof media.coverImage === "object" ? media.coverImage?.bannerImage : undefined);
}

export function normalizeAniListAnime(media: AniListMedia): Anime {
  const episodes = toFiniteNumber(media.episodes);
  return {
    id: String(media.id),
    name: anilistTitle(media),
    jname: firstString(media.title?.native, media.title?.romaji),
    poster: anilistPoster(media),
    banner: anilistBanner(media),
    rating: media.score !== null && media.score !== undefined ? String(media.score) : undefined,
    score: toFiniteNumber(media.score),
    episodes: episodes !== undefined ? { sub: episodes } : undefined,
    totalEpisodes: episodes,
    type: firstString(media.format),
    duration: media.duration !== null && media.duration !== undefined ? `${media.duration} min` : undefined,
    year: toFiniteNumber(media.seasonYear ?? media.year),
    status: firstString(media.status),
    genres: Array.isArray(media.genres) ? media.genres : [],
    description: firstString(media.synopsis, media.description),
    nextAiringEpisode: media.nextAiringEpisode
      ? {
          episode: toFiniteNumber(media.nextAiringEpisode.episode),
          airingAt: toFiniteNumber(media.nextAiringEpisode.airingAt),
        }
      : undefined,
  };
}

export function toSpotlightAnimes(animes: Anime[], limit = 8): SpotlightAnime[] {
  return animes.slice(0, limit).map((anime, index) => ({
    ...anime,
    rank: index + 1,
    description: anime.description ?? "",
    otherInfo: [
      anime.type,
      anime.year ? String(anime.year) : undefined,
      anime.rating ? `★ ${anime.rating}` : undefined,
    ].filter((value): value is string => Boolean(value)),
  }));
}

function toPaginated(raw: AniListListResponse, page: number): Paginated<Anime> {
  return {
    ...normalizePagination(raw.currentPage, raw.hasNextPage, raw.lastPage, page),
    items: (raw.data ?? []).map(normalizeAniListAnime),
  };
}

/** GET /api/anilist/anime/search?q=&page= */
export async function searchAniList(
  query: string,
  page = 1,
  signal?: AbortSignal
): Promise<Paginated<Anime>> {
  const raw = await kenjitsuRequest<AniListListResponse>("/api/anilist/anime/search", {
    query: { q: query, page },
    signal,
  });
  return toPaginated(raw, page);
}

/** GET /api/anilist/anime/top/:category?page= */
export async function getAniListTop(
  category: AniListTopCategory,
  page = 1,
  signal?: AbortSignal
): Promise<Paginated<Anime>> {
  const raw = await kenjitsuRequest<AniListListResponse>(
    `/api/anilist/anime/top/${pathSegment(category)}`,
    { query: { page }, signal }
  );
  return toPaginated(raw, page);
}

/** GET /api/anilist/seasons/:season/:year?page= */
export async function getAniListSeason(
  season: AniListSeason,
  year: number,
  page = 1,
  signal?: AbortSignal
): Promise<Paginated<Anime>> {
  const raw = await kenjitsuRequest<AniListListResponse>(
    `/api/anilist/seasons/${pathSegment(season)}/${pathSegment(year)}`,
    { query: { page }, signal }
  );
  return toPaginated(raw, page);
}

/** GET /api/anilist/anime/:date/airingschedule?page= (date is YYYY-MM-DD) */
export async function getAniListAiringSchedule(
  date: string,
  page = 1,
  signal?: AbortSignal
): Promise<Paginated<Anime>> {
  const raw = await kenjitsuRequest<AniListListResponse>(
    `/api/anilist/anime/${pathSegment(date)}/airingschedule`,
    { query: { page }, signal }
  );
  return toPaginated(raw, page);
}

/** GET /api/anilist/anime/:id */
export async function getAniListAnime(id: number | string, signal?: AbortSignal): Promise<AnimeMetadata> {
  const raw = await kenjitsuRequest<{ data?: AniListMedia }>(
    `/api/anilist/anime/${pathSegment(id)}`,
    { signal }
  );
  const media = raw.data;
  if (!media) throw new Error("AniList returned no metadata for this anime.");

  const totalEpisodes = toFiniteNumber(media.episodes);
  return {
    id: String(media.id),
    name: anilistTitle(media),
    poster: anilistPoster(media),
    banner: anilistBanner(media),
    description: firstString(media.synopsis, media.description) ?? "",
    stats: {
      rating: media.score !== null && media.score !== undefined ? String(media.score) : undefined,
      score: toFiniteNumber(media.score),
      episodes: totalEpisodes !== undefined ? { sub: totalEpisodes } : {},
      type: firstString(media.format),
      duration: media.duration !== null && media.duration !== undefined ? `${media.duration} min` : undefined,
      status: firstString(media.status),
      totalEpisodes,
      year: toFiniteNumber(media.seasonYear ?? media.year),
    },
    moreInfo: {
      japanese: firstString(media.title?.native),
      romaji: firstString(media.title?.romaji),
      synonyms: Array.isArray(media.synonyms) ? media.synonyms : [],
      aired: firstString(media.releaseDate),
      endDate: firstString(media.endDate),
      season: firstString(media.season),
      duration: media.duration !== null && media.duration !== undefined ? `${media.duration} min` : undefined,
      status: firstString(media.status),
      studio: firstString(media.studio),
      producers: Array.isArray(media.producers) ? media.producers : [],
      genres: Array.isArray(media.genres) ? media.genres : [],
      trailer: firstString(media.trailer),
      country: firstString(media.country),
    },
  };
}

/** GET /api/anilist/anime/:id/characters */
export async function getAniListCharacters(
  id: number | string,
  signal?: AbortSignal
): Promise<AniListCharactersResult> {
  const raw = await kenjitsuRequest<AniListCharactersResponse>(
    `/api/anilist/anime/${pathSegment(id)}/characters`,
    { signal }
  );
  return {
    animeId: raw.data?.id ?? Number(id),
    title: raw.data?.title,
    characters: Array.isArray(raw.data?.characters) ? raw.data.characters : [],
  };
}

/** GET /api/anilist/anime/:id/related */
export async function getAniListRelated(
  id: number | string,
  signal?: AbortSignal
): Promise<Anime[]> {
  const raw = await kenjitsuRequest<{ data?: AniListMedia[] }>(
    `/api/anilist/anime/${pathSegment(id)}/related`,
    { signal }
  );
  return (raw.data ?? []).map(normalizeAniListAnime);
}

/**
 * Resolves the provider-specific anime ID for an AniList title.
 * A 404 means "this provider has no match", not a failure.
 */
export async function getAniListMapping(
  anilistId: number | string,
  provider: StreamingProviderId,
  signal?: AbortSignal
): Promise<ProviderMapping | null> {
  try {
    const raw = await kenjitsuRequest<AniListMappingResponse>(
      `/api/anilist/anime/${pathSegment(anilistId)}/mappings`,
      { query: { provider: toAniListMappingProvider(provider) }, signal }
    );
    const mapped = raw.provider;
    if (!mapped || mapped.id === undefined || mapped.id === null) return null;
    return {
      provider,
      id: String(mapped.id),
      name: firstString(mapped.name) ?? `AniList ${anilistId}`,
      romaji: firstString(mapped.romaji),
    };
  } catch (error) {
    if (isKenjitsuError(error) && error.status === 404) return null;
    throw error;
  }
}

/**
 * Queries every supported provider and returns the available mappings in
 * preference order. Partial failures are tolerated; a total failure surfaces
 * the underlying error instead of pretending the title has no sources.
 */
export async function getAniListMappings(
  anilistId: number | string,
  signal?: AbortSignal
): Promise<ProviderMapping[]> {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const settled = await Promise.allSettled(
    STREAMING_PROVIDER_PREFERENCE.map((provider) =>
      getAniListMapping(anilistId, provider, signal)
    )
  );

  const aborted = settled.find(
    (result): result is PromiseRejectedResult =>
      result.status === "rejected" && isAbortError(result.reason)
  );
  if (aborted) throw aborted.reason;

  const mappings = settled
    .filter((result): result is PromiseFulfilledResult<ProviderMapping> => result.status === "fulfilled" && !!result.value)
    .map((result) => result.value);

  if (mappings.length === 0) {
    const failure = settled.find(
      (result): result is PromiseRejectedResult => result.status === "rejected"
    );
    if (failure) throw failure.reason;
  }

  return mappings;
}

/**
 * Builds the whole home page from AniList. Each section settles independently,
 * so one unavailable upstream list does not blank the page.
 */
export async function getAniListHome(signal?: AbortSignal): Promise<HomeData> {
  const { season, year } = getCurrentAniListSeason();
  const today = toScheduleDate();

  const sections: HomeSectionKey[] = [
    "spotlight",
    "trending",
    "popular",
    "topRated",
    "thisSeason",
    "upcoming",
    "airingToday",
  ];

  // Each endpoint is requested exactly once; these are the seven distinct
  // AniList lists the home page renders.
  const requests = await Promise.allSettled([
    getAniListTop("airing", 1, signal),
    getAniListTop("trending", 1, signal),
    getAniListTop("popular", 1, signal),
    getAniListTop("rating", 1, signal),
    getAniListSeason(season, year, 1, signal),
    getAniListTop("upcoming", 1, signal),
    getAniListAiringSchedule(today, 1, signal),
  ]);

  if (requests.every((result) => result.status === "rejected")) {
    throw (requests[0] as PromiseRejectedResult).reason;
  }

  const ok = <T>(index: number, fallback: T): T =>
    requests[index].status === "fulfilled" ? (requests[index] as PromiseFulfilledResult<T>).value : fallback;

  const empty: Paginated<Anime> = {
    items: [],
    currentPage: 1,
    hasNextPage: false,
    lastPage: null,
    totalPages: 1,
  };

  return {
    spotlightAnimes: toSpotlightAnimes(ok(0, empty).items, 8),
    trending: ok(1, empty).items,
    popular: ok(2, empty).items,
    topRated: ok(3, empty).items,
    thisSeason: ok(4, empty).items,
    upcoming: ok(5, empty).items,
    airingToday: ok(6, empty).items,
    seasonLabel: formatSeasonLabel(season, year),
    failedSections: sections.filter(
      (_section, index) => requests[index].status === "rejected"
    ),
  };
}

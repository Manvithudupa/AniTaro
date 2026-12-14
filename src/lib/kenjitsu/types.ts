import type { StreamingProviderId } from "./client";

/* ------------------------------------------------------------------------- */
/* Shared UI / normalised types                                              */
/* ------------------------------------------------------------------------- */

export type AnimeVersion = "sub" | "dub" | "raw";

/**
 * Normalised anime card used everywhere in the UI.
 *
 * `id` is always the AniList ID. Streaming IDs are resolved separately through
 * the mappings endpoint and never stored in this model.
 */
export interface Anime {
  id: string;
  name: string;
  jname?: string;
  poster: string;
  banner?: string;
  rating?: string;
  score?: number;
  episodes?: { sub?: number; dub?: number };
  totalEpisodes?: number;
  type?: string;
  duration?: string;
  year?: number;
  status?: string;
  genres?: string[];
  /** Present on AniList list payloads; used for the spotlight copy. */
  description?: string;
  nextAiringEpisode?: {
    episode?: number;
    airingAt?: number;
  };
}

export interface SpotlightAnime extends Anime {
  rank: number;
  description: string;
  otherInfo?: string[];
}

export interface PageInfo {
  currentPage: number;
  hasNextPage: boolean;
  lastPage: number | null;
  totalPages: number;
}

export interface Paginated<T> extends PageInfo {
  items: T[];
}

export type HomeSectionKey =
  | "spotlight"
  | "trending"
  | "popular"
  | "topRated"
  | "thisSeason"
  | "upcoming"
  | "airingToday";

/** Home page model built entirely from AniList endpoints. */
export interface HomeData {
  spotlightAnimes: SpotlightAnime[];
  trending: Anime[];
  popular: Anime[];
  topRated: Anime[];
  thisSeason: Anime[];
  upcoming: Anime[];
  airingToday: Anime[];
  seasonLabel: string;
  /** Sections whose request failed while the rest of the page loaded. */
  failedSections: HomeSectionKey[];
}

export interface Episode {
  title: string;
  episodeId: string;
  number: number;
  isFiller: boolean;
  hasSub: boolean;
  hasDub: boolean;
  thumbnail?: string;
}

/** Episodes are the only data taken from a streaming provider. */
export interface EpisodeData {
  provider: StreamingProviderId;
  totalEpisodes: number;
  episodes: Episode[];
}

export interface Server {
  serverName: string;
  serverId: string;
  mediaId?: string;
}

export interface ServersData {
  provider: StreamingProviderId;
  sub: Server[];
  dub: Server[];
  raw: Server[];
  episodeId: string;
  /** Only present when the provider documents an episode number here. */
  episodeNo?: number;
}

export interface Source {
  url: string;
  /** "hls" for M3U8 playlists, "mp4"/"video" for progressive files. */
  type: string;
  isM3u8?: boolean;
}

export interface Subtitle {
  file: string;
  label: string;
  kind: string;
  default?: boolean;
}

export interface SourceRange {
  start: number;
  end: number;
}

export interface SourcesData {
  provider: StreamingProviderId;
  sources: Source[];
  subtitles: Subtitle[];
  referer?: string;
  /** Any additional headers the API documents for the stream request. */
  headers?: Record<string, string>;
  intro?: SourceRange;
  outro?: SourceRange;
  /** Non-fatal note supplied by some providers. */
  note?: string;
}

/** AniList metadata for a single title. */
export interface AnimeMetadata {
  id: string;
  name: string;
  poster: string;
  banner?: string;
  description: string;
  stats: {
    rating?: string;
    score?: number;
    episodes: { sub?: number; dub?: number };
    type?: string;
    duration?: string;
    status?: string;
    totalEpisodes?: number;
    year?: number;
  };
  moreInfo: {
    japanese?: string;
    romaji?: string;
    synonyms: string[];
    aired?: string;
    endDate?: string;
    season?: string;
    duration?: string;
    status?: string;
    studio?: string;
    producers: string[];
    genres: string[];
    trailer?: string;
    country?: string;
  };
}

/** A streaming provider entry resolved from an AniList ID. */
export interface ProviderMapping {
  provider: StreamingProviderId;
  /** Provider-specific anime ID. Never valid for another provider. */
  id: string;
  name: string;
  romaji?: string;
}

/* ------------------------------------------------------------------------- */
/* Anikoto streaming payloads                                                */
/* ------------------------------------------------------------------------- */

export interface AnikotoListItem {
  id: string | number;
  name: string;
  romaji?: string | null;
  posterImage?: string | null;
  type?: string | null;
  episodes?: { sub?: number | null; dub?: number | null } | null;
  totalEpisodes?: number | null;
  rating?: string | number | null;
  synopsis?: string | null;
  year?: number | null;
  duration?: string | null;
  score?: number | null;
}

export interface AnikotoEpisode {
  episodeId: string;
  title?: string | null;
  episodeNumber?: number | null;
  hasSub?: boolean | null;
  hasDub?: boolean | null;
  malId?: number | null;
  thumbnail?: string | null;
}

export interface AnikotoDetailsResponse {
  data?: {
    id: string | number;
    name?: string | null;
    totalEpisodes?: number | null;
  };
  providerEpisodes?: AnikotoEpisode[];
}

export interface AnikotoServer {
  serverId?: string | number | null;
  serverName?: string | null;
  mediaId?: string | null;
  eid?: string | null;
}

export interface AnikotoServersResponse {
  data?: {
    sub?: AnikotoServer[];
    dub?: AnikotoServer[];
    raw?: AnikotoServer[];
    episodeId?: string;
    episodeNumber?: number;
    episodeNo?: number;
  };
}

/* ------------------------------------------------------------------------- */
/* Shared streaming payloads (AnimeHeaven / Anipm / Anizone / KAA)           */
/* ------------------------------------------------------------------------- */

export interface StreamingEpisode {
  episodeId: string;
  title?: string | null;
  episodeNumber?: number | null;
  thumbnail?: string | null;
  hasSub?: boolean | null;
  hasDub?: boolean | null;
  airDate?: string | null;
}

export interface StreamingDetailsResponse {
  data?: {
    id: string | number;
    name?: string | null;
  };
  providerEpisodes?: StreamingEpisode[];
}

export interface StreamingSourcesResponse {
  headers?: Record<string, string | undefined> | null;
  data?: {
    sources?: Array<{ url?: string; isM3u8?: boolean; type?: string | null }>;
    subtitles?: Array<{
      url?: string;
      file?: string;
      lang?: string;
      label?: string;
      default?: boolean;
      kind?: string;
    }>;
    intro?: SourceRange;
    outro?: SourceRange;
    note?: string;
  };
}

/* ------------------------------------------------------------------------- */
/* AniList payloads                                                          */
/* ------------------------------------------------------------------------- */

export interface AniListTitle {
  romaji?: string | null;
  english?: string | null;
  native?: string | null;
}

export interface AniListCover {
  image?: string | null;
  bannerImage?: string | null;
  color?: string | null;
}

export interface AniListNextAiringEpisode {
  episode?: number | null;
  id?: number | null;
  airingAt?: number | null;
}

export interface AniListMedia {
  id: number;
  malId?: number | null;
  isAdult?: boolean | null;
  title?: AniListTitle;
  image?: string | null;
  bannerImage?: string | null;
  coverImage?: AniListCover | string | null;
  color?: string | null;
  trailer?: string | null;
  format?: string | null;
  country?: string | null;
  status?: string | null;
  season?: string | null;
  seasonYear?: number | null;
  year?: number | null;
  duration?: number | null;
  episodes?: number | null;
  score?: number | null;
  popularity?: number | null;
  genres?: string[] | null;
  description?: string | null;
  synopsis?: string | null;
  synonyms?: string[] | null;
  studio?: string | null;
  producers?: string[] | null;
  releaseDate?: string | null;
  endDate?: string | null;
  nextAiringEpisode?: AniListNextAiringEpisode | null;
}

export interface AniListCharacter {
  id?: number;
  role?: string | null;
  name?: string | null;
  image?: string | null;
  voiceActors?: Array<{ name?: string | null; language?: string | null; image?: string | null }> | null;
}

export interface AniListCharactersResponse {
  data?: {
    id?: number;
    title?: AniListTitle;
    characters?: AniListCharacter[];
  };
}

export interface AniListCharactersResult {
  animeId: number;
  title?: AniListTitle;
  characters: AniListCharacter[];
}

export interface AniListListResponse {
  data?: AniListMedia[];
  currentPage?: number | null;
  hasNextPage?: boolean | null;
  lastPage?: number | null;
  perPage?: number | null;
}

export interface AniListMappingEntry {
  id?: string | number | null;
  name?: string | null;
  romaji?: string | null;
  provider?: string | null;
  score?: number | null;
}

export interface AniListMappingResponse {
  data?: AniListMedia;
  provider?: AniListMappingEntry;
}

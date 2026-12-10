import type { StreamingProviderId } from "./client";

/**
 * TanStack Query keys.
 *
 * AniList IDs identify catalog entities; streaming keys include the provider
 * and the provider-specific IDs, so data from different providers can never
 * collide.
 */
export const kenjitsuKeys = {
  all: ["kenjitsu"] as const,

  anilistHome: () => [...kenjitsuKeys.all, "anilist", "home"] as const,
  anilistList: (endpoint: string, params: Record<string, string | number | undefined>) =>
    [...kenjitsuKeys.all, "anilist", "list", endpoint, params] as const,
  anilistSearch: (query: string, page: number) =>
    [...kenjitsuKeys.all, "anilist", "search", query, page] as const,
  anilistSuggestions: (query: string) =>
    [...kenjitsuKeys.all, "anilist", "suggestions", query] as const,
  anilistDetails: (id: string) => [...kenjitsuKeys.all, "anilist", "details", id] as const,
  anilistCharacters: (id: string) =>
    [...kenjitsuKeys.all, "anilist", "characters", id] as const,
  anilistRelated: (id: string) => [...kenjitsuKeys.all, "anilist", "related", id] as const,
  anilistMappings: (id: string) => [...kenjitsuKeys.all, "anilist", "mappings", id] as const,
  anilistSchedule: (date: string, page: number) =>
    [...kenjitsuKeys.all, "anilist", "schedule", date, page] as const,

  episodes: (provider: StreamingProviderId, animeId: string) =>
    [...kenjitsuKeys.all, provider, "episodes", animeId] as const,
  servers: (provider: StreamingProviderId, episodeId: string) =>
    [...kenjitsuKeys.all, provider, "servers", episodeId] as const,
  sources: (
    provider: StreamingProviderId,
    episodeId: string,
    version?: string,
    server?: string
  ) => [...kenjitsuKeys.all, provider, "sources", episodeId, version ?? null, server ?? null] as const,
};

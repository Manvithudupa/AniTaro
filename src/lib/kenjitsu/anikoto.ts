import { kenjitsuRequest, pathSegment, toFiniteNumber, type StreamingProviderId } from "./client";
import { normalizeEpisode, normalizeServers, normalizeSources } from "./normalize";
import type {
  AnikotoDetailsResponse,
  AnikotoServersResponse,
  EpisodeData,
  ServersData,
  SourcesData,
  StreamingSourcesResponse,
} from "./types";

/**
 * Anikoto is a streaming source only. Catalog metadata and IDs come from
 * AniList; this module receives the Anikoto ID resolved through the mappings
 * endpoint and never exposes that ID as a catalog identifier.
 */

export const ANIKOTO_PROVIDER: StreamingProviderId = "anikoto";

export const ANIKOTO_VERSIONS = ["sub", "dub", "raw"] as const;

/** Server names accepted by `sources?server=` according to the docs. */
export const ANIKOTO_SOURCE_SERVERS = ["vidstream-2", "hd-1", "hd-2"] as const;

/** GET /api/anikoto/anime/:id (providerEpisodes) */
export async function getAnikotoEpisodes(id: string, signal?: AbortSignal): Promise<EpisodeData> {
  const raw = await kenjitsuRequest<AnikotoDetailsResponse>(
    `/api/anikoto/anime/${pathSegment(id)}`,
    { signal }
  );
  const episodes = (raw.providerEpisodes ?? []).map((episode) => normalizeEpisode(episode));
  return { provider: ANIKOTO_PROVIDER, totalEpisodes: episodes.length, episodes };
}

/** GET /api/anikoto/episode/:episodeId/servers */
export async function getAnikotoServers(episodeId: string, signal?: AbortSignal): Promise<ServersData> {
  const raw = await kenjitsuRequest<AnikotoServersResponse>(
    `/api/anikoto/episode/${pathSegment(episodeId)}/servers`,
    { signal }
  );
  const data = raw.data ?? {};
  return {
    provider: ANIKOTO_PROVIDER,
    sub: normalizeServers(data.sub),
    dub: normalizeServers(data.dub),
    raw: normalizeServers(data.raw),
    episodeId,
    episodeNo: toFiniteNumber(data.episodeNumber ?? data.episodeNo),
  };
}

/**
 * GET /api/anikoto/sources/:episodeId?version=&server=
 * `server` is omitted when not chosen, so the API applies its documented default.
 */
export async function getAnikotoSources(
  episodeId: string,
  options: { version?: import("./types").AnimeVersion; server?: string } = {},
  signal?: AbortSignal
): Promise<SourcesData> {
  // `server` only accepts the documented names; anything else is omitted so the
  // API applies its default instead of rejecting the request.
  const server =
    options.server && (ANIKOTO_SOURCE_SERVERS as readonly string[]).includes(options.server)
      ? options.server
      : undefined;
  const raw = await kenjitsuRequest<StreamingSourcesResponse>(
    `/api/anikoto/sources/${pathSegment(episodeId)}`,
    { query: { version: options.version, server }, signal }
  );
  return normalizeSources(ANIKOTO_PROVIDER, raw);
}

import { firstString, pathSegment, toFiniteNumber, type StreamingProviderId } from "./client";
import type {
  AnikotoEpisode,
  AnikotoServer,
  Anime,
  Episode,
  Server,
  Source,
  SourcesData,
  Subtitle,
} from "./types";

/**
 * Streaming normalisers.
 *
 * Catalog models are normalised in `anilist.ts`; this module only handles
 * provider episodes, servers, sources and the AniList-ID routes.
 */

export function normalizeEpisode(raw: AnikotoEpisode): Episode {
  const number = toFiniteNumber(raw.episodeNumber) ?? 0;
  return {
    episodeId: String(raw.episodeId),
    title: firstString(raw.title) ?? `Episode ${number}`,
    number,
    isFiller: false,
    hasSub: raw.hasSub === true,
    hasDub: raw.hasDub === true,
    thumbnail: firstString(raw.thumbnail),
  };
}

export function normalizeServer(raw: AnikotoServer | null | undefined): Server | null {
  if (!raw) return null;
  const name = firstString(raw.serverName);
  if (!name) return null;
  return {
    serverName: name,
    serverId: raw.serverId === null || raw.serverId === undefined ? name : String(raw.serverId),
    mediaId: firstString(raw.mediaId),
  };
}

export function normalizeServers(raw: AnikotoServer[] | null | undefined): Server[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeServer).filter((server): server is Server => server !== null);
}

/** Turns a provider source entry into a player-ready source without guessing. */
export function normalizeSource(
  raw: { url?: string; isM3u8?: boolean; type?: string | null } | null | undefined
): Source | null {
  const url = firstString(raw?.url);
  if (!url) return null;
  const declared = firstString(raw?.type ?? undefined)?.toLowerCase();
  const isHls =
    raw?.isM3u8 === true ||
    declared === "hls" ||
    declared === "m3u8" ||
    /\.m3u8(\?|$)/i.test(url);
  let type: string = "video";
  if (isHls) type = "hls";
  else if (declared && declared !== "m3u8") type = declared;
  else if (/\.mp4(\?|$)/i.test(url)) type = "mp4";
  return { url, type, isM3u8: isHls };
}

/** Picks the server to use: the requested one when still valid, else the first returned. */
export function resolveSelectedServer(servers: Server[], preferred?: string): string | undefined {
  if (servers.length === 0) return undefined;
  if (preferred && servers.some((server) => server.serverName === preferred)) return preferred;
  return servers[0].serverName;
}

/** Chooses a playable source, preferring documented HLS entries. */
export function selectPlayableSource(sources: SourcesData): Source | null {
  return sources.sources.find((source) => source.type === "hls") ?? sources.sources[0] ?? null;
}

export function normalizeSubtitle(
  raw: {
    url?: string;
    file?: string;
    lang?: string;
    label?: string;
    default?: boolean;
    kind?: string;
  } | null | undefined
): Subtitle | null {
  const file = firstString(raw?.file, raw?.url);
  if (!file) return null;
  return {
    file,
    label: firstString(raw?.label, raw?.lang) ?? "Subtitles",
    kind: firstString(raw?.kind) ?? "captions",
    default: raw?.default === true,
  };
}

/** Ignores zero-length intro/outro ranges the API sometimes returns. */
export function normalizeRange(
  raw: { start?: number; end?: number } | null | undefined
): { start: number; end: number } | undefined {
  const start = toFiniteNumber(raw?.start);
  const end = toFiniteNumber(raw?.end);
  if (start === undefined || end === undefined) return undefined;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return undefined;
  if (start <= 0 && end <= 0) return undefined;
  if (end <= start) return undefined;
  return { start, end };
}

export function normalizeSources(
  provider: StreamingProviderId,
  raw: import("./types").StreamingSourcesResponse
): SourcesData {
  const data = raw.data ?? {};
  const sources = (data.sources ?? []).map(normalizeSource).filter((source): source is Source => source !== null);
  const subtitles = (data.subtitles ?? [])
    .map(normalizeSubtitle)
    .filter((subtitle): subtitle is Subtitle => subtitle !== null);

  const headers: Record<string, string> = {};
  if (raw.headers) {
    for (const [key, value] of Object.entries(raw.headers)) {
      if (typeof value === "string" && value.trim().length > 0) headers[key] = value;
    }
  }

  return {
    provider,
    sources,
    subtitles,
    referer: headers.Referer ?? headers.referer,
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    intro: normalizeRange(data.intro),
    outro: normalizeRange(data.outro),
    note: firstString(data.note),
  };
}

/** AniList IDs are the canonical route IDs, so no provider belongs in the path. */
export function animePath(anime: Pick<Anime, "id">): string {
  return `/anime/${pathSegment(anime.id)}`;
}

export function watchPath(
  anime: Pick<Anime, "id">,
  options: { episodeId?: string; provider?: StreamingProviderId } = {}
): string {
  const params = new URLSearchParams();
  if (options.provider) params.set("provider", options.provider);
  if (options.episodeId) params.set("ep", options.episodeId);
  const query = params.toString();
  return `/watch/${pathSegment(anime.id)}${query ? `?${query}` : ""}`;
}

import type { StreamingProviderId } from "@/lib/api";

const STORAGE_KEY = "continue_watching_v2";

export interface ContinueWatchingEntry {
  provider: StreamingProviderId;
  /** AniList ID. */
  animeId: string;
  animeName: string;
  animePoster: string;
  /** Provider-specific episode ID, valid only for `provider`. */
  episodeId: string;
  episodeNumber: number;
  timestamp: number; // when last watched
}

/** One entry per AniList title, regardless of which provider was used. */
export function continueWatchingKey(entry: Pick<ContinueWatchingEntry, "animeId">): string {
  return entry.animeId;
}

function normalizeEntry(raw: Partial<ContinueWatchingEntry>): ContinueWatchingEntry | null {
  if (!raw || typeof raw.animeId !== "string" || raw.animeId.length === 0) return null;
  return {
    provider: raw.provider ?? "anikoto",
    animeId: raw.animeId,
    animeName: raw.animeName ?? "Unknown title",
    animePoster: raw.animePoster ?? "",
    episodeId: raw.episodeId ?? "",
    episodeNumber: typeof raw.episodeNumber === "number" ? raw.episodeNumber : 1,
    timestamp: typeof raw.timestamp === "number" ? raw.timestamp : Date.now(),
  };
}

export function getContinueWatching(): ContinueWatchingEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => normalizeEntry(entry as Partial<ContinueWatchingEntry>))
      .filter((entry): entry is ContinueWatchingEntry => entry !== null);
  } catch {
    return [];
  }
}

export function getContinueWatchingForAnime(animeId: string): ContinueWatchingEntry | null {
  return getContinueWatching().find((entry) => entry.animeId === animeId) ?? null;
}

export function setContinueWatching(entry: ContinueWatchingEntry) {
  const key = continueWatchingKey(entry);
  const entries = getContinueWatching().filter((e) => continueWatchingKey(e) !== key);
  entries.unshift({ ...entry, timestamp: Date.now() });
  // Keep max 20 entries
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 20)));
}

export function removeContinueWatching(animeId: string) {
  const entries = getContinueWatching().filter((entry) => entry.animeId !== animeId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

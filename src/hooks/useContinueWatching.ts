import { isStreamingProviderId, type StreamingProviderId } from "@/lib/api";
import { readStorage, writeStorage } from "@/lib/storage";
import { isValidAniListId, isValidEpisodeId } from "@/lib/validation";

const STORAGE_KEY = "continue_watching_v2";
const MAX_ENTRIES = 20;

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

/**
 * Accepts entries written by this version only. Anything missing a usable
 * AniList ID, provider, or provider episode ID is discarded instead of being
 * repaired into an unplayable link.
 */
function normalizeEntry(raw: unknown): ContinueWatchingEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const entry = raw as Partial<ContinueWatchingEntry>;

  if (!isValidAniListId(entry.animeId)) return null;
  if (!isStreamingProviderId(entry.provider)) return null;
  if (!isValidEpisodeId(entry.episodeId)) return null;

  const episodeNumber =
    typeof entry.episodeNumber === "number" && Number.isFinite(entry.episodeNumber)
      ? Math.max(1, Math.trunc(entry.episodeNumber))
      : 1;
  const timestamp =
    typeof entry.timestamp === "number" && Number.isFinite(entry.timestamp)
      ? entry.timestamp
      : 0;

  return {
    provider: entry.provider,
    animeId: entry.animeId,
    animeName:
      typeof entry.animeName === "string" && entry.animeName.trim()
        ? entry.animeName
        : "Unknown title",
    animePoster: typeof entry.animePoster === "string" ? entry.animePoster : "",
    episodeId: entry.episodeId,
    episodeNumber,
    timestamp,
  };
}

function readEntries(): ContinueWatchingEntry[] {
  const raw = readStorage(STORAGE_KEY);
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const seen = new Set<string>();
  const entries: ContinueWatchingEntry[] = [];
  for (const candidate of parsed) {
    const entry = normalizeEntry(candidate);
    if (!entry || seen.has(entry.animeId)) continue;
    seen.add(entry.animeId);
    entries.push(entry);
  }
  return entries;
}

function writeEntries(entries: ContinueWatchingEntry[]): void {
  writeStorage(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
}

export function getContinueWatching(): ContinueWatchingEntry[] {
  return readEntries();
}

export function getContinueWatchingForAnime(animeId: string): ContinueWatchingEntry | null {
  if (!isValidAniListId(animeId)) return null;
  return readEntries().find((entry) => entry.animeId === animeId) ?? null;
}

export function setContinueWatching(entry: ContinueWatchingEntry): void {
  const valid = normalizeEntry({ ...entry, timestamp: Date.now() });
  if (!valid) return;

  const entries = readEntries().filter(
    (candidate) => continueWatchingKey(candidate) !== continueWatchingKey(valid)
  );
  entries.unshift(valid);
  writeEntries(entries);
}

export function removeContinueWatching(animeId: string): void {
  if (!isValidAniListId(animeId)) return;
  writeEntries(readEntries().filter((entry) => entry.animeId !== animeId));
}

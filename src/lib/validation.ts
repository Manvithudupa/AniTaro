/** Shared input validation used before any network or storage call. */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** AniList IDs are positive integers (the route parameter is a string). */
export function isValidAniListId(value: string | null | undefined): value is string {
  return !!value && /^[1-9]\d{0,11}$/.test(value);
}

/** Provider episode IDs are opaque but URL-safe; empty values are never valid. */
export function isValidEpisodeId(value: string | null | undefined): value is string {
  return !!value && /^[A-Za-z0-9._:-]{1,256}$/.test(value);
}

export function isUuid(value: string | null | undefined): value is string {
  return !!value && UUID_RE.test(value);
}

export const COMMENT_MAX_LENGTH = 2000;
export const COMMENT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const COMMENT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

/**
 * Normalises user-written text: trims, strips control characters that would
 * corrupt rendering, and enforces a maximum length. Returns null when nothing
 * meaningful remains.
 */
export function sanitizeCommentContent(
  value: string | null | undefined,
  maxLength = COMMENT_MAX_LENGTH
): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/\r\n/g, "\n")
    .split("")
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
    })
    .join("")
    .trim();
  if (cleaned.length === 0) return null;
  return cleaned.slice(0, maxLength);
}

/** Keeps unique, well-formed mentioned profiles and never notifies the author. */
export function sanitizeMentionIds(
  ids: Array<string | null | undefined> | null | undefined,
  authorId?: string | null,
  limit = 10
): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (!isUuid(id) || id === authorId || seen.has(id)) continue;
    seen.add(id);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

/** Validates an image before upload. Returns an error message or null. */
export function validateCommentImage(file: File): string | null {
  if (!(COMMENT_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Use a JPEG, PNG, WebP, or GIF image.";
  }
  if (file.size > COMMENT_IMAGE_MAX_BYTES) {
    return "Images must be smaller than 5 MB.";
  }
  return null;
}

/** Only http(s) attachments are rendered. */
export function isSafeHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

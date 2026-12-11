/** localStorage can throw in private modes; every UI read/write goes through here. */
export function readStorage(key: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, value);
  } catch {
    // Preferences are optional; the player keeps working without persistence.
  }
}

export function readFlag(key: string): boolean {
  return readStorage(key) === "true";
}

/**
 * Development-only logging. Production builds stay quiet; callers still handle
 * the error state they report to the user.
 */
export function logDevError(message: string, error: unknown): void {
  if (import.meta.env.DEV) {
    console.error(message, error);
  }
}

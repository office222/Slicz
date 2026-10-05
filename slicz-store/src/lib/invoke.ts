import { db } from '@/lib/db';

/**
 * Calls an edge function and surfaces the REAL error message the function
 * returned. The database client throws a generic "non-2xx status code" error
 * and drops the body, which would leave users (and the owner) with nothing
 * actionable, so we read the response body off the error context.
 */
export async function invokeFn<T = Record<string, unknown>>(
  slug: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await db.functions.invoke(slug, { body });

  if (error) {
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
      try {
        const payload = await context.json();
        if (payload?.error) throw new Error(String(payload.error));
        if (payload) return payload as T;
      } catch (parseError) {
        if (parseError instanceof Error && parseError.message && !/JSON/i.test(parseError.message)) {
          throw parseError;
        }
      }
    }
    throw new Error(error.message || 'The server could not complete that request.');
  }

  if (data && typeof data === 'object' && 'error' in data && (data as { error?: unknown }).error) {
    throw new Error(String((data as { error: unknown }).error));
  }

  return data as T;
}

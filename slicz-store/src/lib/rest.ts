import { db } from '@/lib/db';

/**
 * Minimal REST data layer.
 *
 * The bundled database client does not serialise column filters reliably against
 * this project's host — `.eq()` comes back unfiltered, which would make an
 * update touch every row. These helpers talk to the REST endpoint directly,
 * where filters behave correctly, and still respect row-level security by
 * sending the signed-in user's access token.
 */

const REST_URL = 'https://prj8f753b26028eb96c6da0.databasepad.com/rest/v1';
const ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6ImQzZTliZGZkLTM1ZTUtNGM3NC1iNTYxLWE0ZWY1NTAzZjBjOSJ9.eyJwcm9qZWN0SWQiOiJwcmo4Zjc1M2IyNjAyOGViOTZjNmRhMCIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNzg3MTgyOTg2LCJleHAiOjIxMDI1NDI5ODYsImlzcyI6ImZhbW91cy5kYXRhYmFzZXBhZCIsImF1ZCI6ImZhbW91cy5jbGllbnRzIn0.prJUmJ0GKFo4lA7k7kvjC5wdWVcJ1DAvD_XlL2I0nxo';

export type Filter = { column: string; op: string; value: string | number | boolean | string[] };

export const eq = (column: string, value: string | number | boolean): Filter => ({
  column,
  op: 'eq',
  value,
});
export const lte = (column: string, value: number): Filter => ({ column, op: 'lte', value });
export const gte = (column: string, value: number): Filter => ({ column, op: 'gte', value });
/**
 * Case-insensitive "contains" match. This host's REST layer does not accept the
 * `*` wildcard shorthand — only literal SQL `%` wildcards return rows.
 */
export const ilike = (column: string, value: string): Filter => ({
  column,
  op: 'ilike',
  value: `%${value}%`,
});
export const inList = (column: string, values: string[]): Filter => ({
  column,
  op: 'in',
  value: values,
});

export type QueryOptions = {
  select?: string;
  filters?: Filter[];
  or?: string;
  order?: { column: string; ascending?: boolean };
  limit?: number;
};

const buildParams = (opts: QueryOptions) => {
  const params = new URLSearchParams();
  params.set('select', opts.select ?? '*');
  for (const f of opts.filters ?? []) {
    // This host rejects quoted list members (a quoted uuid fails to parse), so
    // values go in bare with separator characters removed.
    const value = Array.isArray(f.value)
      ? `(${f.value.map((v) => String(v).replace(/["(),]/g, '')).join(',')})`
      : String(f.value);
    params.append(f.column, `${f.op}.${value}`);
  }
  if (opts.or) params.set('or', `(${opts.or})`);
  if (opts.order) {
    params.set('order', `${opts.order.column}.${opts.order.ascending === false ? 'desc' : 'asc'}`);
  }
  if (opts.limit) params.set('limit', String(opts.limit));
  return params;
};

const authHeaders = async (extra: Record<string, string> = {}) => {
  let token = ANON_KEY;
  try {
    const { data } = await db.auth.getSession();
    if (data.session?.access_token) token = data.session.access_token;
  } catch {
    /* fall back to the anonymous key */
  }
  return {
    apikey: ANON_KEY,
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...extra,
  };
};

const handle = async (res: Response) => {
  const text = await res.text();
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const parsed = JSON.parse(text);
      message = parsed.message || parsed.error || parsed.hint || message;
    } catch {
      if (text) message = text.slice(0, 200);
    }
    throw new Error(message);
  }
  if (!text) return [];
  try {
    return JSON.parse(text);
  } catch {
    return [];
  }
};

export async function selectRows<T>(table: string, opts: QueryOptions = {}): Promise<T[]> {
  const res = await fetch(`${REST_URL}/${table}?${buildParams(opts).toString()}`, {
    headers: await authHeaders(),
  });
  const rows = await handle(res);
  return (Array.isArray(rows) ? rows : []) as T[];
}

export async function selectOne<T>(table: string, opts: QueryOptions = {}): Promise<T | null> {
  const rows = await selectRows<T>(table, { ...opts, limit: 1 });
  return rows[0] ?? null;
}

export async function insertRows<T>(
  table: string,
  rows: Record<string, unknown> | Array<Record<string, unknown>>,
): Promise<T[]> {
  const res = await fetch(`${REST_URL}/${table}`, {
    method: 'POST',
    headers: await authHeaders({ Prefer: 'return=representation' }),
    body: JSON.stringify(rows),
  });
  const data = await handle(res);
  return (Array.isArray(data) ? data : [data]) as T[];
}

export async function updateRows<T>(
  table: string,
  filters: Filter[],
  patch: Record<string, unknown>,
): Promise<T[]> {
  if (filters.length === 0) throw new Error('Refusing to update every row: no filter supplied.');
  const params = buildParams({ filters, select: '*' });
  params.delete('select');
  const res = await fetch(`${REST_URL}/${table}?${params.toString()}`, {
    method: 'PATCH',
    headers: await authHeaders({ Prefer: 'return=representation' }),
    body: JSON.stringify(patch),
  });
  const data = await handle(res);
  return (Array.isArray(data) ? data : [data]) as T[];
}

export async function upsertRow<T>(
  table: string,
  row: Record<string, unknown>,
  onConflict: string,
): Promise<T[]> {
  const res = await fetch(`${REST_URL}/${table}?on_conflict=${onConflict}`, {
    method: 'POST',
    headers: await authHeaders({
      Prefer: 'resolution=merge-duplicates,return=representation',
    }),
    body: JSON.stringify(row),
  });
  const data = await handle(res);
  return (Array.isArray(data) ? data : [data]) as T[];
}

export async function deleteRows(table: string, filters: Filter[]): Promise<void> {
  if (filters.length === 0) throw new Error('Refusing to delete every row: no filter supplied.');
  const params = buildParams({ filters });
  params.delete('select');
  const res = await fetch(`${REST_URL}/${table}?${params.toString()}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  await handle(res);
}

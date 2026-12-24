/**
 * Google Activity — writing rows to google_activity_entries in batches (a
 * search history can hold 100,000 or more).
 */

type Executor = { query: (sql: string, values?: unknown[]) => Promise<{ rowCount: number | null }> };

const BATCH = 2000;

/** Text Postgres accepts in text and jsonb: no NULs or halves of split emoji, at most `max` long. */
export function cleanText(text: string, max: number): string {
  return text.slice(0, max).replace(/\0|\p{Surrogate}/gu, '');
}

/** Insert entries, skipping ones already there (same id or source_ref). Returns how many were added. */
export async function insertEntries(client: Executor, userId: string, rows: Record<string, unknown>[]): Promise<number> {
  let added = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const result = await client.query(
      `INSERT INTO google_activity_entries (id, user_id, product, kind, title, url, occurred_at, timezone, details,
                                            source_ref, source_filename, created_at)
       SELECT COALESCE(r.id, gen_random_uuid()), $1, r.product, r.kind, r.title, r.url, r.occurred_at, r.timezone,
              COALESCE(r.details, '{}'::jsonb), r.source_ref, r.source_filename, COALESCE(r.created_at, NOW())
         FROM jsonb_to_recordset($2::jsonb) AS r(
                id uuid, product text, kind text, title text, url text, occurred_at timestamptz, timezone text,
                details jsonb, source_ref text, source_filename text, created_at timestamptz)
       ON CONFLICT DO NOTHING`,
      [userId, JSON.stringify(rows.slice(i, i + BATCH))],
    );
    added += result.rowCount ?? 0;
  }
  return added;
}

/**
 * Tracks plugin — talking to Strava: each user's API app credentials, their
 * sign-in (OAuth authorization code flow) and tokens, and the API calls.
 *
 * Every user brings their own Strava API app (Client ID + Secret from
 * https://www.strava.com/settings/api). Samsung Health (and most watches)
 * upload GPS workouts to Strava, which is how a watch's routes reach
 * WhereWeWere: Health Connect's exercise routes don't leave the phone.
 *
 * Strava limits each app to a number of reads per 15 minutes and per day.
 * Every answer reports the usage; `StravaRateLimited` stops a sync before the
 * limit is reached, and says when it may continue.
 */

import crypto from 'crypto';
import { query } from '../../../server/src/db';

const OAUTH = 'https://www.strava.com/oauth';
export const API = 'https://www.strava.com/api/v3';

/** Read the user's activities, including ones only they can see. */
export const SCOPES = ['read', 'activity:read_all'];

/** Where Strava sends the browser back after sign-in, relative to the app's origin. */
export const CALLBACK_PATH = '/api/v1/tracks/strava/callback';

/** How long a started sign-in may take before its state is refused. */
const SIGN_IN_TTL_MS = 15 * 60 * 1000;
/** Refresh an access token this long before Strava says it expires. */
const TOKEN_MARGIN_MS = 5 * 60 * 1000;
/** Stop this many requests short of a limit, leaving room for the UI's own calls. */
const LIMIT_HEADROOM = 3;

export type StravaTransport = (url: string, init?: RequestInit) => Promise<Response>;

const realTransport: StravaTransport = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });

// Tests never reach Strava: they inject a fake with setStravaTransport.
let transport: StravaTransport | null = process.env.NODE_ENV === 'test' ? null : realTransport;

export function setStravaTransport(next: StravaTransport | null): void {
  transport = next;
}

/**
 * Something the user should be told. `status` is the HTTP status to answer
 * with (never 401/403: the client treats those as being signed out of
 * WhereWeWere); `upstream` is Strava's own status when it answered.
 */
export class StravaError extends Error {
  constructor(message: string, readonly status = 400, readonly upstream?: number) {
    super(message);
  }
}

/** Strava's rate limit is reached (or nearly): nothing more until `until`. */
export class StravaRateLimited extends StravaError {
  constructor(readonly until: Date) {
    super(`Strava's rate limit was reached; the sync continues after ${until.toISOString()}.`, 502, 429);
  }
}

export const NOT_CONFIGURED = 'Add your Strava API app in Settings → Tracks first.';
export const NOT_CONNECTED = 'Connect your Strava account in Settings → Tracks first.';

async function send(url: string, init?: RequestInit): Promise<Response> {
  if (!transport) throw new StravaError('Strava is unavailable.', 502);
  try {
    return await transport(url, init);
  } catch (err) {
    throw new StravaError(`Couldn't reach Strava: ${err instanceof Error ? err.message : 'network error'}`, 502);
  }
}

// ---------------------------------------------------------------------------
// Rate limits
// ---------------------------------------------------------------------------

/** The next 15-minute boundary (Strava's windows start at :00, :15, :30, :45 UTC). */
export function nextQuarterHour(now: Date): Date {
  const q = 15 * 60 * 1000;
  return new Date(Math.floor(now.getTime() / q) * q + q);
}

/** The next UTC midnight, when Strava's daily count starts over. */
export function nextUtcMidnight(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/**
 * When the usage headers say the app is (nearly) out of requests, the time
 * it may continue; otherwise null. Reads both the overall and the read
 * limits ("15-minute,daily" pairs).
 */
export function limitReachedUntil(headers: Headers, now = new Date()): Date | null {
  let until: Date | null = null;
  for (const prefix of ['X-RateLimit', 'X-ReadRateLimit']) {
    const limit = headers.get(`${prefix}-Limit`)?.split(',').map(Number);
    const usage = headers.get(`${prefix}-Usage`)?.split(',').map(Number);
    if (!limit || !usage || limit.length < 2 || usage.length < 2) continue;
    if (limit.some((n) => !Number.isFinite(n)) || usage.some((n) => !Number.isFinite(n))) continue;
    let at: Date | null = null;
    if (usage[1] >= limit[1] - LIMIT_HEADROOM) at = nextUtcMidnight(now);
    else if (usage[0] >= limit[0] - LIMIT_HEADROOM) at = nextQuarterHour(now);
    if (at && (!until || at > until)) until = at;
  }
  return until;
}

// ---------------------------------------------------------------------------
// Account rows
// ---------------------------------------------------------------------------

export interface StravaAccount {
  clientId: string;
  clientSecret: string;
  athleteId: string | null;
  athleteName: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  tokenExpiresAt: Date | null;
  oauthState: string | null;
  oauthRedirectUri: string | null;
  oauthStartedAt: Date | null;
  rateLimitedUntil: Date | null;
}

export async function getAccount(userId: string): Promise<StravaAccount | null> {
  const r = await query(
    `SELECT client_id, client_secret, athlete_id::text, athlete_name, access_token, refresh_token, token_expires_at,
            oauth_state, oauth_redirect_uri, oauth_started_at, rate_limited_until
     FROM tracks_strava_accounts WHERE user_id = $1`,
    [userId],
  );
  const row = r.rows[0];
  if (!row) return null;
  const date = (v: unknown) => (v ? new Date(v as string) : null);
  return {
    clientId: row.client_id,
    clientSecret: row.client_secret,
    athleteId: row.athlete_id,
    athleteName: row.athlete_name,
    accessToken: row.access_token,
    refreshToken: row.refresh_token,
    tokenExpiresAt: date(row.token_expires_at),
    oauthState: row.oauth_state,
    oauthRedirectUri: row.oauth_redirect_uri,
    oauthStartedAt: date(row.oauth_started_at),
    rateLimitedUntil: date(row.rate_limited_until),
  };
}

const CLIENT_ID_RE = /^\d{1,12}$/;
const CLIENT_SECRET_RE = /^[0-9a-f]{40}$/i;

/**
 * Save the app credentials. Strava has no app-only token to check them
 * with, so a wrong pair shows up at sign-in. A different Client ID signs the
 * user out.
 */
export async function saveCredentials(userId: string, rawId: unknown, rawSecret: unknown): Promise<void> {
  const clientId = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  const clientSecret = typeof rawSecret === 'string' ? rawSecret.trim() : '';
  if (!CLIENT_ID_RE.test(clientId) || !CLIENT_SECRET_RE.test(clientSecret)) {
    throw new StravaError(
      'The Client ID is a number and the Client Secret is 40 letters and digits, both from your app at strava.com/settings/api.',
    );
  }
  const keep = (col: string) => `CASE WHEN tracks_strava_accounts.client_id = EXCLUDED.client_id THEN tracks_strava_accounts.${col} END`;
  await query(
    `INSERT INTO tracks_strava_accounts (user_id, client_id, client_secret) VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET
       client_secret = EXCLUDED.client_secret,
       client_id = EXCLUDED.client_id,
       athlete_id = ${keep('athlete_id')},
       athlete_name = ${keep('athlete_name')},
       access_token = ${keep('access_token')},
       refresh_token = ${keep('refresh_token')},
       token_expires_at = ${keep('token_expires_at')},
       scope = ${keep('scope')},
       connected_at = ${keep('connected_at')},
       updated_at = NOW()`,
    [userId, clientId, clientSecret],
  );
}

/** Tell Strava to revoke the sign-in (best effort: the tokens are forgotten either way). */
async function deauthorize(account: StravaAccount | null): Promise<void> {
  if (!account?.accessToken || !transport) return;
  try {
    await send(`${OAUTH}/deauthorize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ access_token: account.accessToken }).toString(),
    });
  } catch {
    // Strava unreachable: the token expires on its own within hours.
  }
}

/** Forget the Strava app and the sign-in. Imported tracks stay. */
export async function removeAccount(userId: string): Promise<void> {
  await deauthorize(await getAccount(userId));
  await query(`DELETE FROM tracks_strava_accounts WHERE user_id = $1`, [userId]);
}

/** Sign out of Strava but keep the app credentials (and the tracks). */
export async function disconnect(userId: string, reason: string | null = null, revoke = true): Promise<void> {
  if (revoke) await deauthorize(await getAccount(userId));
  await query(
    `UPDATE tracks_strava_accounts
     SET access_token = NULL, refresh_token = NULL, token_expires_at = NULL, scope = NULL, connected_at = NULL,
         last_error = COALESCE($2, last_error), updated_at = NOW()
     WHERE user_id = $1`,
    [userId, reason],
  );
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  expires_in?: number;
  athlete?: { id?: number; firstname?: string | null; lastname?: string | null; username?: string | null };
}

/** Seconds from now until the token expires, from either field Strava sends. */
function expiresInS(t: TokenResponse): number {
  if (typeof t.expires_at === 'number') return Math.max(0, t.expires_at - Math.floor(Date.now() / 1000));
  return t.expires_in ?? 6 * 3600;
}

async function tokenRequest(account: StravaAccount, body: Record<string, string>): Promise<TokenResponse> {
  const res = await send(`${OAUTH}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: account.clientId, client_secret: account.clientSecret, ...body }).toString(),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<TokenResponse> & {
    message?: string;
    errors?: { resource?: string; field?: string; code?: string }[];
  };
  if (res.ok && typeof data.access_token === 'string') return data as TokenResponse;
  if (res.status >= 500) throw new StravaError('Strava is unavailable; try again later.', 502, res.status);
  if (res.status === 429) throw new StravaRateLimited(nextQuarterHour(new Date()));
  const fields = (data.errors ?? []).map((e) => `${e.field ?? ''}`);
  if (fields.includes('client_id') || fields.includes('client_secret')) {
    throw new StravaError('Strava rejected the Client ID or Client Secret.', 400, res.status);
  }
  if (body.grant_type === 'refresh_token' || fields.includes('code') || fields.includes('refresh_token')) {
    throw new StravaError('Strava no longer accepts this sign-in. Connect your account again.', 409, res.status);
  }
  throw new StravaError(`Strava refused the request${data.message ? `: ${data.message}` : ''}.`, 400, res.status);
}

const refreshing = new Map<string, Promise<string>>();

/** The signed-in user's access token, refreshed when it is about to expire. */
export async function userAccessToken(userId: string): Promise<string> {
  const account = await getAccount(userId);
  if (!account) throw new StravaError(NOT_CONFIGURED, 409);
  if (!account.refreshToken) throw new StravaError(NOT_CONNECTED, 409);
  if (account.accessToken && account.tokenExpiresAt && account.tokenExpiresAt.getTime() - Date.now() > TOKEN_MARGIN_MS) {
    return account.accessToken;
  }
  // One refresh per user at a time: Strava rotates the refresh token.
  const pending = refreshing.get(userId);
  if (pending) return pending;
  const run = (async () => {
    try {
      const t = await tokenRequest(account, { grant_type: 'refresh_token', refresh_token: account.refreshToken as string });
      await query(
        `UPDATE tracks_strava_accounts
         SET access_token = $2, refresh_token = COALESCE($3, refresh_token),
             token_expires_at = NOW() + make_interval(secs => $4), updated_at = NOW()
         WHERE user_id = $1`,
        [userId, t.access_token, t.refresh_token ?? null, expiresInS(t)],
      );
      return t.access_token;
    } catch (err) {
      if (err instanceof StravaError && err.status === 409) await disconnect(userId, err.message, false);
      throw err;
    } finally {
      refreshing.delete(userId);
    }
  })();
  refreshing.set(userId, run);
  return run;
}

// ---------------------------------------------------------------------------
// API calls
// ---------------------------------------------------------------------------

/**
 * GET an API path (relative to /api/v3). Stops with StravaRateLimited when
 * Strava says the limit is reached, or when this answer leaves (almost) no
 * room under it — the answer is still returned in that case, and the next
 * call throws. Other non-2xx answers throw StravaError with `upstream` set.
 */
export async function stravaGet<T = unknown>(userId: string, token: string, path: string): Promise<T> {
  const until = await rateLimitedUntil(userId);
  if (until) throw new StravaRateLimited(until);
  const url = `${API}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await send(url, { headers: { Authorization: `Bearer ${token}` } });
  const reached = limitReachedUntil(res.headers);
  if (res.status === 429) {
    const at = reached ?? nextQuarterHour(new Date());
    await setRateLimited(userId, at);
    throw new StravaRateLimited(at);
  }
  if (reached) await setRateLimited(userId, reached);
  if (res.status >= 500) throw new StravaError('Strava is unavailable; try again later.', 502, res.status);
  const data = await res.json().catch(() => null);
  if (res.ok) return data as T;
  if (res.status === 401) {
    // An expired or revoked token, or one missing the activity scope.
    throw new StravaError('Strava sign-in expired or lacks access to activities. Connect your account again.', 409, 401);
  }
  const message = (data as { message?: string } | null)?.message;
  throw new StravaError(`Strava refused the request${message ? `: ${message}` : ''}.`, 400, res.status);
}

async function rateLimitedUntil(userId: string): Promise<Date | null> {
  const r = await query(
    `SELECT rate_limited_until FROM tracks_strava_accounts WHERE user_id = $1 AND rate_limited_until > NOW()`,
    [userId],
  );
  return r.rows[0] ? new Date(r.rows[0].rate_limited_until) : null;
}

async function setRateLimited(userId: string, until: Date): Promise<void> {
  await query(`UPDATE tracks_strava_accounts SET rate_limited_until = $2 WHERE user_id = $1`, [userId, until.toISOString()]);
}

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

/** The redirect URL for an app served at `origin`, or null when it isn't an http(s) origin. */
export function redirectUriFor(origin: unknown): string | null {
  if (typeof origin !== 'string' || origin.length > 500) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return `${url.origin}${CALLBACK_PATH}`;
  } catch {
    return null;
  }
}

/** Start a sign-in: remember a fresh state and return the Strava page to send the browser to. */
export async function startAuthorization(userId: string, origin: unknown): Promise<string> {
  const account = await getAccount(userId);
  if (!account) throw new StravaError(NOT_CONFIGURED, 409);
  const redirectUri = redirectUriFor(origin);
  if (!redirectUri) throw new StravaError('Unrecognised address for this app.');
  const state = crypto.randomBytes(24).toString('hex');
  await query(
    `UPDATE tracks_strava_accounts SET oauth_state = $2, oauth_redirect_uri = $3, oauth_started_at = NOW(), updated_at = NOW()
     WHERE user_id = $1`,
    [userId, state, redirectUri],
  );
  const params = new URLSearchParams({
    client_id: account.clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    approval_prompt: 'auto',
    scope: SCOPES.join(','),
    state,
  });
  return `${OAUTH}/authorize?${params}`;
}

/** Finish a sign-in from Strava's redirect: check the state and scope, trade the code for tokens. */
export async function completeAuthorization(
  userId: string,
  params: { code?: unknown; state?: unknown; error?: unknown; scope?: unknown },
): Promise<{ athleteName: string | null }> {
  const account = await getAccount(userId);
  if (!account) throw new StravaError(NOT_CONFIGURED);
  const fresh =
    account.oauthState &&
    account.oauthRedirectUri &&
    account.oauthStartedAt &&
    Date.now() - account.oauthStartedAt.getTime() < SIGN_IN_TTL_MS &&
    typeof params.state === 'string' &&
    params.state.length === account.oauthState.length &&
    crypto.timingSafeEqual(Buffer.from(params.state), Buffer.from(account.oauthState));
  // The state is single-use, whatever happens next.
  await query(`UPDATE tracks_strava_accounts SET oauth_state = NULL, oauth_started_at = NULL WHERE user_id = $1`, [userId]);
  if (!fresh) throw new StravaError('That Strava sign-in expired or was started elsewhere. Press Connect again.');
  if (typeof params.error === 'string') {
    throw new StravaError(params.error === 'access_denied' ? 'Strava access was not allowed.' : `Strava said: ${params.error}.`);
  }
  if (typeof params.code !== 'string' || !params.code) throw new StravaError('Strava sent no sign-in code.');
  // Strava lets the user untick scopes; without activity access there is nothing to sync.
  const granted = typeof params.scope === 'string' ? params.scope.split(',') : [];
  if (!granted.includes('activity:read_all') && !granted.includes('activity:read')) {
    throw new StravaError('WhereWeWere needs to read your activities. Connect again and leave "View data about your activities" ticked.');
  }

  const t = await tokenRequest(account, { grant_type: 'authorization_code', code: params.code });
  const a = t.athlete ?? {};
  const name = [a.firstname, a.lastname].filter((s) => typeof s === 'string' && s.trim()).join(' ') || a.username || null;
  await query(
    `UPDATE tracks_strava_accounts
     SET access_token = $2, refresh_token = $3, token_expires_at = NOW() + make_interval(secs => $4), scope = $5,
         athlete_id = $6, athlete_name = $7, connected_at = NOW(), last_error = NULL, updated_at = NOW()
     WHERE user_id = $1`,
    [userId, t.access_token, t.refresh_token ?? null, expiresInS(t), granted.join(','), a.id ?? null, name],
  );
  return { athleteName: name };
}

export interface StravaStatus {
  configured: boolean;
  connected: boolean;
  client_id: string | null;
  athlete_name: string | null;
  last_synced_at: string | null;
  last_attempt_at: string | null;
  last_error: string | null;
  last_summary: unknown;
  rate_limited_until: string | null;
  /** Activities by what became of them. */
  counts: { imported: number; pending: number; no_gps: number; duplicate: number; failed: number };
}

export async function getStatus(userId: string): Promise<StravaStatus> {
  const r = await query(
    `SELECT a.client_id, a.athlete_name, a.refresh_token IS NOT NULL AS connected,
            a.last_synced_at, a.last_attempt_at, a.last_error, a.last_summary,
            CASE WHEN a.rate_limited_until > NOW() THEN a.rate_limited_until END AS rate_limited_until
     FROM tracks_strava_accounts a WHERE a.user_id = $1`,
    [userId],
  );
  const counts = { imported: 0, pending: 0, no_gps: 0, duplicate: 0, failed: 0 };
  const c = await query(
    `SELECT status, COUNT(*)::int AS n FROM tracks_strava_activities WHERE user_id = $1 GROUP BY status`,
    [userId],
  );
  for (const row of c.rows) if (row.status in counts) counts[row.status as keyof typeof counts] = row.n;
  const row = r.rows[0];
  return {
    configured: !!row,
    connected: !!row?.connected,
    client_id: row?.client_id ?? null,
    athlete_name: row?.athlete_name ?? null,
    last_synced_at: row?.last_synced_at ?? null,
    last_attempt_at: row?.last_attempt_at ?? null,
    last_error: row?.last_error ?? null,
    last_summary: row?.last_summary ?? null,
    rate_limited_until: row?.rate_limited_until ?? null,
    counts,
  };
}

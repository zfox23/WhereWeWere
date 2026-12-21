/**
 * Strava routes of the Tracks plugin, mounted on its /tracks router (before
 * the `/:id` routes):
 *
 *   GET    /strava/status        app set up? signed in? last sync, activity counts
 *   PUT    /strava/credentials   { client_id, client_secret }: save the app
 *   DELETE /strava               forget the app and the sign-in (tracks stay)
 *   POST   /strava/authorize     { origin } -> { url }: the Strava sign-in page
 *   GET    /strava/callback      Strava's redirect back; ends on Data › Connections › Strava
 *   POST   /strava/disconnect    sign out, keeping the app (and the tracks)
 *
 * The sync itself runs as the `strava-sync` job and automatically (see
 * services/stravaSync.ts).
 */

import type { Request, Response, Router } from 'express';
import { currentUserId } from '../../server/src/auth/context';
import {
  CALLBACK_PATH,
  completeAuthorization,
  disconnect,
  getStatus,
  removeAccount,
  saveCredentials,
  startAuthorization,
  StravaError,
} from './services/stravaApi';

function sendError(res: Response, err: unknown, what: string): void {
  if (err instanceof StravaError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error(`Error ${what}:`, err);
  res.status(500).json({ error: `Failed ${what}` });
}

const SETTINGS_PATH = '/data?tab=connection:strava';

export function mountStravaRoutes(router: Router): void {
  const status = async () => ({ ...(await getStatus(currentUserId())), callback_path: CALLBACK_PATH });

  router.get('/strava/status', async (_req: Request, res: Response) => {
    try {
      res.json(await status());
    } catch (err) {
      sendError(res, err, 'loading the Strava status');
    }
  });

  router.put('/strava/credentials', async (req: Request, res: Response) => {
    try {
      await saveCredentials(currentUserId(), req.body?.client_id, req.body?.client_secret);
      res.json(await status());
    } catch (err) {
      sendError(res, err, 'saving the Strava app');
    }
  });

  router.delete('/strava', async (_req: Request, res: Response) => {
    try {
      await removeAccount(currentUserId());
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, 'removing Strava');
    }
  });

  router.post('/strava/authorize', async (req: Request, res: Response) => {
    try {
      res.json({ url: await startAuthorization(currentUserId(), req.body?.origin) });
    } catch (err) {
      sendError(res, err, 'starting the Strava sign-in');
    }
  });

  // A browser navigation from Strava, not an API call: always answer with a
  // redirect to the settings page, carrying the outcome.
  router.get('/strava/callback', async (req: Request, res: Response) => {
    try {
      await completeAuthorization(currentUserId(), {
        code: req.query.code,
        state: req.query.state,
        error: req.query.error,
        scope: req.query.scope,
      });
      res.redirect(`${SETTINGS_PATH}&strava=connected`);
    } catch (err) {
      if (!(err instanceof StravaError)) console.error('Error finishing the Strava sign-in:', err);
      const message = err instanceof StravaError ? err.message : 'Connecting Strava failed.';
      res.redirect(`${SETTINGS_PATH}&strava_error=${encodeURIComponent(message)}`);
    }
  });

  router.post('/strava/disconnect', async (_req: Request, res: Response) => {
    try {
      await disconnect(currentUserId());
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, 'disconnecting Strava');
    }
  });
}

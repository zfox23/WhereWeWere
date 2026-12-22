/**
 * Data Toys' needs: GET /api/v1/toys/:toyId/needs answers, for the
 * signed-in user, how much of each kind of data a toy is made from is in
 * WhereWeWere (PluginToy.needs; computed by the owning plugin's
 * `toyNeeds[toyId]`).
 */

import { Router, type Request, type Response } from 'express';
import { currentUserId } from '../auth/context';
import { allPlugins } from '../plugins/registry';

const router = Router();

router.get('/:toyId/needs', async (req: Request, res: Response) => {
  const toyId = String(req.params.toyId);
  const plugin = allPlugins().find((p) => p.server.toyNeeds && Object.hasOwn(p.server.toyNeeds, toyId));
  if (!plugin) return res.status(404).json({ error: 'No such toy' });
  try {
    res.json(await plugin.server.toyNeeds![toyId](currentUserId()));
  } catch (err) {
    console.error(`Toy needs (${toyId}) failed:`, err);
    res.status(500).json({ error: 'Could not check what this toy needs' });
  }
});

export const toysRouter = router;

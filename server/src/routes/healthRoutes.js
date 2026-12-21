import { Router } from 'express';

/**
 * Exact mandatory competition health contract: GET /api/health -> { "status": "ok" }
 */
export function createHealthRouter() {
  const router = Router();
  router.get('/', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  return router;
}

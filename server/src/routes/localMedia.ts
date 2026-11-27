import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../middleware/auth.js';
import { listLocalDirectory } from '../services/localMedia.js';

export async function localMediaRoutes(app: FastifyInstance) {
  app.get('/api/local/list', { preHandler: requireAuth }, async (req, reply) => {
    if (req.user!.role !== 'admin' && !req.user!.canAccessLocalMedia) {
      return reply.code(403).send({ error: 'You do not have permission to browse server local media' });
    }
    const relPath = ((req.query as { path?: string }).path || '/').toString();
    try {
      return listLocalDirectory(relPath);
    } catch (err) {
      return reply.code(400).send({ error: (err as Error).message });
    }
  });
}

import type { FastifyReply, FastifyRequest } from 'fastify';
import { toSafeUser } from '../db/index.js';
import { verifySessionJwt } from '../db/crypto.js';
import { userRepo } from '../repositories/userRepo.js';
import type { SafeUser } from '../types.js';

declare module 'fastify' {
  interface FastifyRequest {
    user?: SafeUser;
  }
}

export function authenticateToken(token: string | undefined): SafeUser | null {
  if (!token) return null;
  const payload = verifySessionJwt(token);
  if (!payload) return null;
  const row = userRepo.findById(payload.uid);
  if (!row || row.is_active !== 1) return null;
  return toSafeUser(row);
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const authHeader = req.headers.authorization;
  let token: string | undefined;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (typeof (req.query as Record<string, unknown>)?.token === 'string') {
    token = (req.query as Record<string, string>).token;
  }

  const user = authenticateToken(token);
  if (!user) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  req.user = user;
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  await requireAuth(req, reply);
  if (reply.sent) return;
  if (req.user?.role !== 'admin') {
    return reply.code(403).send({ error: 'Admin permission required' });
  }
}

import type { FastifyInstance } from 'fastify';
import { encryptSecret } from '../db/crypto.js';
import { requireAuth } from '../middleware/auth.js';
import { openlistRepo } from '../repositories/openlistRepo.js';
import {
  collectOpenListVideos,
  invalidateAccountCache,
  listOpenListDir,
  normalizeBaseUrl,
  normalizeOpenListPath,
  testOpenListAccount,
} from '../services/openlist.js';
import type { OpenListAccountRow } from '../types.js';

function sanitizeAccount(row: OpenListAccountRow) {
  return {
    id: row.id,
    label: row.label,
    baseUrl: row.base_url,
    authType: row.auth_type,
    username: row.username,
    rootPath: row.root_path,
    createdAt: row.created_at,
  };
}

export async function openlistRoutes(app: FastifyInstance) {
  app.get('/api/openlist/accounts', { preHandler: requireAuth }, async (req) => {
    const rows = openlistRepo.listByUser(req.user!.id);
    return { accounts: rows.map(sanitizeAccount) };
  });

  app.post('/api/openlist/accounts', { preHandler: requireAuth }, async (req, reply) => {
    const body = (req.body || {}) as {
      label?: string;
      baseUrl?: string;
      authType?: 'password' | 'token';
      username?: string;
      secret?: string;
      rootPath?: string;
    };

    const label = (body.label || '').trim();
    const authType = body.authType === 'token' ? 'token' : 'password';
    const username = (body.username || '').trim();
    const secret = (body.secret || '').trim();
    const rootPath = normalizeOpenListPath(body.rootPath || '/');

    if (!label) return reply.code(400).send({ error: 'Label is required' });
    if (!body.baseUrl) return reply.code(400).send({ error: 'OpenList URL is required' });
    if (!secret) return reply.code(400).send({ error: 'Password or Token is required' });
    if (authType === 'password' && !username) {
      return reply.code(400).send({ error: 'Username is required for password auth' });
    }

    let baseUrl: string;
    try {
      baseUrl = normalizeBaseUrl(body.baseUrl);
    } catch (err) {
      return reply.code(400).send({ error: (err as Error).message });
    }

    const row = openlistRepo.create({
      userId: req.user!.id,
      label,
      baseUrl,
      authType,
      username: authType === 'password' ? username : null,
      secretEncrypted: encryptSecret(secret),
      rootPath,
    });
    return reply.code(201).send({ account: sanitizeAccount(row) });
  });

  app.patch('/api/openlist/accounts/:id', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const existing = openlistRepo.findByIdForUser(id, req.user!.id);
    if (!existing) return reply.code(404).send({ error: 'OpenList account not found' });

    const body = (req.body || {}) as {
      label?: string;
      baseUrl?: string;
      authType?: 'password' | 'token';
      username?: string;
      secret?: string;
      rootPath?: string;
    };

    const label = body.label !== undefined ? body.label.trim() : existing.label;
    if (!label) return reply.code(400).send({ error: 'Label is required' });

    const authType = body.authType ?? existing.auth_type;
    const username = body.username !== undefined ? body.username.trim() : existing.username || '';
    if (authType === 'password' && !username) {
      return reply.code(400).send({ error: 'Username is required for password auth' });
    }

    const rootPath = body.rootPath !== undefined ? normalizeOpenListPath(body.rootPath) : existing.root_path;
    const secretEncrypted = body.secret?.trim() ? encryptSecret(body.secret.trim()) : existing.secret_encrypted;

    let baseUrl = existing.base_url;
    if (body.baseUrl !== undefined) {
      try {
        baseUrl = normalizeBaseUrl(body.baseUrl);
      } catch (err) {
        return reply.code(400).send({ error: (err as Error).message });
      }
    }

    const updated = openlistRepo.updateForUser(id, req.user!.id, {
      label,
      baseUrl,
      authType,
      username: authType === 'password' ? username : null,
      secretEncrypted,
      rootPath,
    });
    invalidateAccountCache(id);
    return { account: sanitizeAccount(updated) };
  });

  app.delete('/api/openlist/accounts/:id', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const deleted = openlistRepo.deleteForUser(id, req.user!.id);
    if (!deleted) return reply.code(404).send({ error: 'OpenList account not found' });
    invalidateAccountCache(id);
    return { ok: true };
  });

  app.post('/api/openlist/accounts/:id/test', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const account = openlistRepo.findByIdForUser(id, req.user!.id);
    if (!account) return reply.code(404).send({ error: 'OpenList account not found' });

    try {
      return await testOpenListAccount(account);
    } catch (err) {
      return reply.code(400).send({ ok: false, error: (err as Error).message });
    }
  });

  app.post('/api/openlist/accounts/:id/list', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const account = openlistRepo.findByIdForUser(id, req.user!.id);
    if (!account) return reply.code(404).send({ error: 'OpenList account not found' });

    const body = (req.body || {}) as {
      path?: string;
      page?: number;
      perPage?: number;
      password?: string;
      refresh?: boolean;
    };
    const dirPath = body.path || account.root_path || '/';

    try {
      const result = await listOpenListDir(
        account,
        dirPath,
        body.page || 1,
        body.perPage || 200,
        body.password || '',
        Boolean(body.refresh)
      );
      return {
        path: normalizeOpenListPath(dirPath),
        content: result.content,
        total: result.total,
      };
    } catch (err) {
      return reply.code(400).send({ error: (err as Error).message });
    }
  });

  app.post('/api/openlist/accounts/:id/collect', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    const account = openlistRepo.findByIdForUser(id, req.user!.id);
    if (!account) return reply.code(404).send({ error: 'OpenList account not found' });

    const body = (req.body || {}) as { paths?: unknown; password?: string };
    const paths = Array.isArray(body.paths)
      ? body.paths.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
      : [];
    if (paths.length === 0) {
      return reply.code(400).send({ error: 'Please select at least one folder path' });
    }

    try {
      const result = await collectOpenListVideos(account, paths, {
        password: body.password || '',
      });
      return result;
    } catch (err) {
      return reply.code(400).send({ error: (err as Error).message });
    }
  });
}

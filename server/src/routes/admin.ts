import type { FastifyInstance } from 'fastify';
import { toSafeUser } from '../db/index.js';
import { requireAdmin } from '../middleware/auth.js';
import { settingsRepo } from '../repositories/settingsRepo.js';
import { userRepo } from '../repositories/userRepo.js';
import { roomManager } from '../services/roomManager.js';

export async function adminRoutes(app: FastifyInstance) {
  app.get('/api/admin/users', { preHandler: requireAdmin }, async () => {
    return { users: userRepo.listAllSafe() };
  });

  app.patch('/api/admin/users/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const targetId = Number((req.params as { id: string }).id);
    const body = (req.body || {}) as {
      role?: 'admin' | 'user';
      isActive?: boolean;
      canAccessLocalMedia?: boolean;
      displayName?: string;
    };

    const target = userRepo.findById(targetId);
    if (!target) return reply.code(404).send({ error: 'User not found' });

    if (body.role !== undefined && body.role !== 'admin' && body.role !== 'user') {
      return reply.code(400).send({ error: 'Invalid role' });
    }

    const nextRole = body.role ?? target.role;
    const nextActive = body.isActive !== undefined ? body.isActive : target.is_active === 1;

    if (target.role === 'admin' && (nextRole !== 'admin' || !nextActive)) {
      if (userRepo.countActiveAdmins() <= 1) {
        return reply.code(400).send({ error: 'Cannot remove or disable the last active administrator' });
      }
    }

    const nextLocal =
      body.canAccessLocalMedia !== undefined ? body.canAccessLocalMedia : target.can_access_local_media === 1;
    const nextDisplayName = body.displayName !== undefined ? body.displayName.trim() : target.display_name;

    const updated = userRepo.updateAdminFields(targetId, {
      role: nextRole,
      isActive: nextActive,
      canAccessLocalMedia: nextLocal,
      displayName: nextDisplayName || target.display_name,
    });
    return { user: toSafeUser(updated) };
  });

  app.delete('/api/admin/users/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const targetId = Number((req.params as { id: string }).id);
    if (targetId === req.user!.id) {
      return reply.code(400).send({ error: 'Cannot delete your own account' });
    }
    const target = userRepo.findById(targetId);
    if (!target) return reply.code(404).send({ error: 'User not found' });

    if (target.role === 'admin' && target.is_active === 1 && userRepo.countActiveAdmins() <= 1) {
      return reply.code(400).send({ error: 'Cannot delete the last active administrator' });
    }

    userRepo.deleteById(targetId);
    return { ok: true };
  });

  app.get('/api/admin/settings', { preHandler: requireAdmin }, async () => {
    return settingsRepo.getSystemSettings();
  });

  app.patch('/api/admin/settings', { preHandler: requireAdmin }, async (req) => {
    const body = (req.body || {}) as {
      allowRegistration?: boolean;
      defaultLocalMediaAccess?: boolean;
      requireCaptcha?: boolean;
    };
    return settingsRepo.updateSystemSettings(body);
  });

  app.get('/api/admin/rooms', { preHandler: requireAdmin }, async () => {
    return { rooms: roomManager.listRoomSummaries() };
  });
}

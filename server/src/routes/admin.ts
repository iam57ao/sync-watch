import type { FastifyInstance } from 'fastify';
import { toSafeUser } from '../db/index.js';
import { requireAdmin } from '../middleware/auth.js';
import { openlistRepo } from '../repositories/openlistRepo.js';
import { settingsRepo } from '../repositories/settingsRepo.js';
import { userRepo } from '../repositories/userRepo.js';
import { invalidateAccountCache } from '../services/openlist.js';
import { roomManager } from '../services/roomManager.js';

export async function adminRoutes(app: FastifyInstance) {
  app.get('/api/admin/users', { preHandler: requireAdmin }, async () => {
    return { users: userRepo.listAllSafe() };
  });

  app.patch('/api/admin/users/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const targetId = Number((req.params as { id: string }).id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return reply.code(400).send({ error: '无效的用户 ID' });
    }
    const body = (req.body || {}) as {
      role?: 'admin' | 'user';
      isActive?: boolean;
      canAccessLocalMedia?: boolean;
      displayName?: string;
    };

    const target = userRepo.findById(targetId);
    if (!target) return reply.code(404).send({ error: '用户不存在' });

    if (body.role !== undefined && body.role !== 'admin' && body.role !== 'user') {
      return reply.code(400).send({ error: '无效的角色类型' });
    }

    const nextRole = body.role ?? target.role;
    const nextActive = body.isActive !== undefined ? body.isActive : target.is_active === 1;

    if (target.role === 'admin' && (nextRole !== 'admin' || !nextActive)) {
      if (userRepo.countActiveAdmins() <= 1) {
        return reply.code(400).send({ error: '不能降级或禁用最后一个活跃的管理员账号' });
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

    if (!nextActive && target.is_active === 1) {
      roomManager.disconnectUserEverywhere(targetId, '你的账号已被管理员禁用');
    }

    return { user: toSafeUser(updated) };
  });

  app.delete('/api/admin/users/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const targetId = Number((req.params as { id: string }).id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return reply.code(400).send({ error: '无效的用户 ID' });
    }
    if (targetId === req.user!.id) {
      return reply.code(400).send({ error: '不能删除当前正在登录的管理员账号' });
    }
    const target = userRepo.findById(targetId);
    if (!target) return reply.code(404).send({ error: '用户不存在' });

    if (target.role === 'admin' && target.is_active === 1 && userRepo.countActiveAdmins() <= 1) {
      return reply.code(400).send({ error: '不能删除最后一个活跃的管理员账号' });
    }

    const openlistAccounts = openlistRepo.listByUser(targetId);
    for (const acc of openlistAccounts) {
      invalidateAccountCache(acc.id);
    }
    roomManager.closeRoomsByHost(targetId);
    roomManager.disconnectUserEverywhere(targetId, '你的账号已被管理员删除');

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

import type { FastifyInstance } from 'fastify';
import { toSafeUser } from '../db/index.js';
import { hashPassword, signJwt, verifyPassword } from '../db/crypto.js';
import { requireAuth } from '../middleware/auth.js';
import { settingsRepo } from '../repositories/settingsRepo.js';
import { userRepo } from '../repositories/userRepo.js';
import { createCaptcha, verifyCaptcha } from '../services/captcha.js';
import { SlidingWindowRateLimiter } from '../utils/rateLimit.js';

const authSubmitLimiter = new SlidingWindowRateLimiter(30, 5 * 60 * 1000);
const captchaFetchLimiter = new SlidingWindowRateLimiter(60, 5 * 60 * 1000);

export async function authRoutes(app: FastifyInstance) {
  app.get('/api/auth/status', async () => {
    const settings = settingsRepo.getSystemSettings();
    return {
      allowRegistration: settings.allowRegistration,
      hasUsers: userRepo.count() > 0,
      requireCaptcha: settings.requireCaptcha,
    };
  });

  app.get('/api/auth/captcha', async (req, reply) => {
    const limit = captchaFetchLimiter.consume(`captcha:${req.ip}`);
    if (!limit.allowed) {
      return reply
        .code(429)
        .header('Retry-After', limit.retryAfterSeconds)
        .send({ error: '请求验证码过于频繁，请稍后再试' });
    }
    reply.header('Cache-Control', 'no-store');
    return createCaptcha();
  });

  app.post('/api/auth/register', async (req, reply) => {
    const limit = authSubmitLimiter.consume(`auth:${req.ip}`);
    if (!limit.allowed) {
      return reply
        .code(429)
        .header('Retry-After', limit.retryAfterSeconds)
        .send({ error: '尝试次数过多，请稍后再试' });
    }

    const body = (req.body || {}) as {
      username?: string;
      password?: string;
      displayName?: string;
      captchaId?: string;
      captchaAnswer?: string;
    };

    const settings = settingsRepo.getSystemSettings();
    if (settings.requireCaptcha) {
      if (!verifyCaptcha(body.captchaId, body.captchaAnswer)) {
        return reply.code(400).send({ error: '验证码错误或已过期，请重新输入' });
      }
    }

    const username = (body.username || '').trim();
    const password = body.password || '';
    const displayName = (body.displayName || username).trim();

    if (!/^[a-zA-Z0-9_-]{3,32}$/.test(username)) {
      return reply.code(400).send({ error: 'Username must be 3-32 characters (letters, numbers, _, -)' });
    }
    if (password.length < 6) {
      return reply.code(400).send({ error: 'Password must be at least 6 characters' });
    }

    const isFirstUser = userRepo.count() === 0;
    if (!isFirstUser && !settings.allowRegistration) {
      return reply.code(403).send({ error: 'Registration is currently disabled by administrator' });
    }

    if (userRepo.findByUsername(username)) {
      return reply.code(409).send({ error: 'Username already exists' });
    }

    const role = isFirstUser ? 'admin' : 'user';
    const defaultLocal = settings.defaultLocalMediaAccess;

    const row = userRepo.create({
      username,
      displayName: displayName || username,
      passwordHash: hashPassword(password),
      role,
      canAccessLocalMedia: isFirstUser || defaultLocal,
    });

    const user = toSafeUser(row);
    const token = signJwt({ uid: user.id });
    return reply.code(201).send({ token, user });
  });

  app.post('/api/auth/login', async (req, reply) => {
    const limit = authSubmitLimiter.consume(`auth:${req.ip}`);
    if (!limit.allowed) {
      return reply
        .code(429)
        .header('Retry-After', limit.retryAfterSeconds)
        .send({ error: '尝试次数过多，请稍后再试' });
    }

    const body = (req.body || {}) as {
      username?: string;
      password?: string;
      captchaId?: string;
      captchaAnswer?: string;
    };

    if (settingsRepo.getSystemSettings().requireCaptcha) {
      if (!verifyCaptcha(body.captchaId, body.captchaAnswer)) {
        return reply.code(400).send({ error: '验证码错误或已过期，请重新输入' });
      }
    }

    const username = (body.username || '').trim();
    const password = body.password || '';

    if (!username || !password) {
      return reply.code(400).send({ error: 'Username and password are required' });
    }

    const row = userRepo.findByUsername(username);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return reply.code(401).send({ error: 'Invalid username or password' });
    }
    if (row.is_active !== 1) {
      return reply.code(403).send({ error: 'Account is disabled' });
    }

    const user = toSafeUser(row);
    const token = signJwt({ uid: user.id });
    return { token, user };
  });

  app.get('/api/auth/me', { preHandler: requireAuth }, async (req) => {
    return { user: req.user };
  });

  app.patch('/api/auth/password', { preHandler: requireAuth }, async (req, reply) => {
    const body = (req.body || {}) as {
      currentPassword?: string;
      newPassword?: string;
      displayName?: string;
    };

    const row = userRepo.findById(req.user!.id);
    if (!row) return reply.code(404).send({ error: 'User not found' });

    const updates: { displayName?: string; passwordHash?: string } = {};

    if (body.displayName !== undefined) {
      const dn = body.displayName.trim();
      if (dn.length < 1 || dn.length > 40) {
        return reply.code(400).send({ error: 'Display name must be 1-40 characters' });
      }
      updates.displayName = dn;
    }

    if (body.newPassword) {
      if (!body.currentPassword || !verifyPassword(body.currentPassword, row.password_hash)) {
        return reply.code(400).send({ error: 'Current password is incorrect' });
      }
      if (body.newPassword.length < 6) {
        return reply.code(400).send({ error: 'New password must be at least 6 characters' });
      }
      updates.passwordHash = hashPassword(body.newPassword);
    }

    const updated = userRepo.updateProfile(row.id, updates);
    return { user: toSafeUser(updated) };
  });
}

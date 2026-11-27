import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config.js';
import { closeDb } from './db/index.js';
import { shutdownFfmpegProcesses, startCacheCleaner } from './services/ffmpeg.js';
import { authRoutes } from './routes/auth.js';
import { adminRoutes } from './routes/admin.js';
import { openlistRoutes } from './routes/openlist.js';
import { localMediaRoutes } from './routes/localMedia.js';
import { roomRoutes } from './routes/rooms.js';
import { mediaRoutes } from './routes/media.js';
import { setupSocket } from './socket/index.js';

async function bootstrap() {
  const app = Fastify({
    logger: {
      level: 'info',
    },
  });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  app.get('/api/health', async () => {
    return { status: 'ok', time: new Date().toISOString() };
  });

  await app.register(authRoutes);
  await app.register(adminRoutes);
  await app.register(openlistRoutes);
  await app.register(localMediaRoutes);
  await app.register(roomRoutes);
  await app.register(mediaRoutes);

  if (fs.existsSync(config.publicDir)) {
    const indexPath = path.join(config.publicDir, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf-8') : null;

    await app.register(fastifyStatic, {
      root: config.publicDir,
      prefix: '/',
      wildcard: false,
    });

    app.setNotFoundHandler(async (req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/socket.io/')) {
        return reply.code(404).send({ error: 'Not Found' });
      }
      if (cachedIndexHtml) {
        return reply.type('text/html; charset=utf-8').send(cachedIndexHtml);
      }
      return reply.code(404).send({ error: 'Frontend build not found' });
    });
  }

  const io = new SocketIOServer(app.server, {
    cors: {
      origin: true,
      credentials: true,
    },
  });
  setupSocket(io);
  startCacheCleaner();

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info(`Received ${signal}, shutting down gracefully...`);
    shutdownFfmpegProcesses();
    io.close();
    await app.close().catch(() => {});
    closeDb();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: config.port, host: '0.0.0.0' });
  app.log.info(`SyncWatch server listening on http://0.0.0.0:${config.port}`);
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  closeDb();
  process.exit(1);
});

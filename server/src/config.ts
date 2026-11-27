import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

interface PersistedSecrets {
  jwtSecret: string;
  encryptionKey: string;
}

const dataDir = path.resolve(process.env.DATA_DIR || './data');
const mediaDir = path.resolve(process.env.MEDIA_DIR || './media');
const publicDir = path.resolve(process.env.PUBLIC_DIR || path.resolve(process.cwd(), '../web/dist'));

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(mediaDir, { recursive: true });

function loadOrCreateSecrets(): PersistedSecrets {
  const secretsPath = path.join(dataDir, '.secrets.json');
  let stored: Partial<PersistedSecrets> = {};

  if (fs.existsSync(secretsPath)) {
    try {
      stored = JSON.parse(fs.readFileSync(secretsPath, 'utf-8'));
    } catch {
      stored = {};
    }
  }

  const jwtSecret = process.env.JWT_SECRET?.trim() || stored.jwtSecret || crypto.randomBytes(48).toString('hex');
  const encryptionKey =
    process.env.ENCRYPTION_KEY?.trim() || stored.encryptionKey || crypto.randomBytes(32).toString('hex');

  if (stored.jwtSecret !== jwtSecret || stored.encryptionKey !== encryptionKey || !fs.existsSync(secretsPath)) {
    try {
      fs.writeFileSync(secretsPath, JSON.stringify({ jwtSecret, encryptionKey }, null, 2), { mode: 0o600 });
    } catch {
      // Ignore write error if mounted read-only, though /data should be writable
    }
  }

  return { jwtSecret, encryptionKey };
}

const secrets = loadOrCreateSecrets();

export const config = {
  port: Number(process.env.PORT || 3000),
  dataDir,
  mediaDir,
  publicDir,
  cacheDir: path.join(dataDir, 'cache', 'hls'),
  subCacheDir: path.join(dataDir, 'cache', 'subs'),
  jwtSecret: secrets.jwtSecret,
  encryptionKeyBytes: crypto.createHash('sha256').update(secrets.encryptionKey).digest(),
  allowRegistrationDefault: (process.env.ALLOW_REGISTRATION ?? 'true').toLowerCase() === 'true',
  defaultLocalMediaAccessDefault: (process.env.DEFAULT_LOCAL_MEDIA_ACCESS ?? 'false').toLowerCase() === 'true',
  adminUsername: process.env.ADMIN_USERNAME?.trim() || '',
  adminPassword: process.env.ADMIN_PASSWORD?.trim() || '',
};

fs.mkdirSync(config.cacheDir, { recursive: true });
fs.mkdirSync(config.subCacheDir, { recursive: true });

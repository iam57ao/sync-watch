import crypto from 'node:crypto';
import { config } from '../config.js';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', config.encryptionKeyBytes, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }
  const [ivStr, tagStr, dataStr] = parts;
  const iv = Buffer.from(ivStr, 'base64url');
  const tag = Buffer.from(tagStr, 'base64url');
  const data = Buffer.from(dataStr, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', config.encryptionKeyBytes, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function signHmac(data: string): string {
  return crypto.createHmac('sha256', config.jwtSecret).update(data).digest('base64url');
}

export function signJwt(payload: Record<string, unknown>, expiresInSeconds = 7 * 24 * 3600): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }));
  const signature = signHmac(`${header}.${body}`);
  return `${header}.${body}.${signature}`;
}

export function verifyJwt<T = Record<string, unknown>>(token: string): T | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = signHmac(`${header}.${body}`);
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { exp?: number } & T;
    if (typeof parsed.exp === 'number' && parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifySessionJwt(token: string): { uid: number } | null {
  const payload = verifyJwt<{ uid?: number; typ?: string }>(token);
  if (!payload || typeof payload.uid !== 'number') return null;
  if (payload.typ && payload.typ !== 'auth') return null;
  return { uid: payload.uid };
}

export interface StreamTokenPayload {
  uid: number;
  rid: string;
  iid: number;
  exp: number;
}

export function signStreamToken(userId: number, roomId: string, itemId: number, ttlSeconds = 6 * 3600): string {
  return signJwt({ typ: 'stream', uid: userId, rid: roomId, iid: itemId }, ttlSeconds);
}

export function verifyStreamToken(token: string): StreamTokenPayload | null {
  const decoded = verifyJwt<StreamTokenPayload & { typ?: string }>(token);
  if (!decoded || decoded.typ !== 'stream') return null;
  return decoded;
}

export interface ProxyTokenPayload {
  typ: 'proxy';
  u: string;
  h?: Record<string, string>;
  exp: number;
}

export function signProxyToken(targetUrl: string, headers?: Record<string, string>, ttlSeconds = 6 * 3600): string {
  return signJwt({ typ: 'proxy', u: targetUrl, h: headers }, ttlSeconds);
}

export function verifyProxyToken(token: string): ProxyTokenPayload | null {
  const decoded = verifyJwt<ProxyTokenPayload>(token);
  if (!decoded || decoded.typ !== 'proxy' || !decoded.u) return null;
  return decoded;
}

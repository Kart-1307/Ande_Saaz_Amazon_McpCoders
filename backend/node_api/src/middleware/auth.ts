import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import type { AuthUserContext } from '../types/recipe.js';

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUserContext;
}

interface JwtPayload {
  sub?: string;
  exp?: number;
  iat?: number;
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function verifyHs256Jwt(token: string, secret: string): JwtPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64)) as { alg?: string };
  if (header.alg !== 'HS256') {
    throw new Error('Unsupported JWT algorithm.');
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  const actualBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    throw new Error('Invalid token signature.');
  }

  const payload = JSON.parse(base64UrlDecode(payloadB64)) as JwtPayload;
  if (typeof payload.exp === 'number' && Date.now() / 1000 > payload.exp) {
    throw new Error('Your session has expired. Please log in again.');
  }
  return payload;
}

function lookupUserInAuthDb(userId: number): AuthUserContext | null {
  const db = new DatabaseSync(env.authDbPath);
  try {
    const row = db
      .prepare('SELECT id, name, email, family_name FROM users WHERE id = ?')
      .get(userId) as
      | { id: number; name: string; email: string; family_name: string | null }
      | undefined;
    if (!row) return null;
    return {
      userId: row.id,
      name: row.name,
      email: row.email,
      familyName: row.family_name,
      familyId: `user-${row.id}`,
    };
  } finally {
    db.close();
  }
}

export function authenticateToken(token: string): AuthUserContext {
  const payload = verifyHs256Jwt(token, env.authJwtSecret);
  const userId = Number(payload.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new Error('Invalid user subject in token.');
  }
  const user = lookupUserInAuthDb(userId);
  if (!user) {
    throw new Error('User account no longer exists.');
  }
  return user;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    req.authUser = authenticateToken(token);
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid authentication token.';
    res.status(401).json({ error: message });
  }
}

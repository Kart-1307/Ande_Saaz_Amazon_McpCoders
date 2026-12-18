import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import type { AudioStorageService, PresignedUploadResult } from './storageInterface.js';

export interface SignedLocalAudioTokenPayload {
  key: string;
  action: 'put' | 'get';
  contentType?: string;
  exp: number;
}

export function signLocalAudioToken(payload: SignedLocalAudioTokenPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.authJwtSecret)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyLocalAudioToken(token: string): SignedLocalAudioTokenPayload {
  const [data, sig] = token.split('.');
  if (!data || !sig) {
    throw new Error('Invalid signed audio token.');
  }
  const expected = crypto
    .createHmac('sha256', env.authJwtSecret)
    .update(data)
    .digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    throw new Error('Invalid audio signature.');
  }
  const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SignedLocalAudioTokenPayload;
  if (Date.now() > parsed.exp) {
    throw new Error('Signed audio URL has expired.');
  }
  return parsed;
}

/**
 * Local private disk vault used automatically when AWS_S3_BUCKET is not yet configured.
 * Mirrors S3 presigned PUT/GET semantics with expiring HMAC-signed URLs.
 */
export class LocalAudioStorageService implements AudioStorageService {
  readonly backendName = 'local-vault' as const;
  private readonly baseDir: string;
  private readonly publicBaseUrl: string;

  constructor(baseDir = env.localAudioDir, publicBaseUrl = `http://${env.host}:${env.port}`) {
    this.baseDir = baseDir;
    this.publicBaseUrl = publicBaseUrl.replace(/\/$/, '');
  }

  private resolveSafePath(key: string): string {
    const clean = key.replace(/^\/+/, '').replace(/\.\./g, '');
    const resolved = path.resolve(this.baseDir, clean);
    if (!resolved.startsWith(path.resolve(this.baseDir))) {
      throw new Error('Invalid audio storage key.');
    }
    return resolved;
  }

  async createPresignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSeconds = 900
  ): Promise<PresignedUploadResult> {
    await fs.mkdir(path.dirname(this.resolveSafePath(key)), { recursive: true });
    const token = signLocalAudioToken({
      key,
      action: 'put',
      contentType,
      exp: Date.now() + expiresInSeconds * 1000,
    });
    return {
      uploadUrl: `${this.publicBaseUrl}/storage/upload/${token}`,
      key,
      contentType,
      storageBackend: this.backendName,
    };
  }

  async writeObject(key: string, data: Buffer): Promise<void> {
    const filePath = this.resolveSafePath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, data);
  }

  async readObjectPath(key: string): Promise<string> {
    const filePath = this.resolveSafePath(key);
    await fs.access(filePath);
    return filePath;
  }

  async readObjectBuffer(key: string): Promise<Buffer> {
    const filePath = this.resolveSafePath(key);
    return fs.readFile(filePath);
  }

  async verifyObjectExists(key: string): Promise<{ exists: boolean; sizeBytes: number }> {
    try {
      const stats = await fs.stat(this.resolveSafePath(key));
      return { exists: stats.isFile(), sizeBytes: stats.size };
    } catch {
      return { exists: false, sizeBytes: 0 };
    }
  }

  async createPresignedPlaybackUrl(
    key: string,
    expiresInSeconds = 3600
  ): Promise<string | null> {
    const check = await this.verifyObjectExists(key);
    if (!check.exists) return null;
    const token = signLocalAudioToken({
      key,
      action: 'get',
      exp: Date.now() + expiresInSeconds * 1000,
    });
    return `${this.publicBaseUrl}/storage/play/${token}`;
  }

  async deleteObject(key: string): Promise<void> {
    try {
      await fs.unlink(this.resolveSafePath(key));
    } catch {
      // ignore missing file
    }
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    try {
      const dir = path.dirname(this.resolveSafePath(prefix));
      const basePrefix = path.basename(prefix);
      const entries = await fs.readdir(dir);
      await Promise.all(
        entries
          .filter((name) => name.startsWith(basePrefix))
          .map((name) => fs.unlink(path.join(dir, name)).catch(() => undefined))
      );
    } catch {
      // ignore missing directory
    }
  }
}

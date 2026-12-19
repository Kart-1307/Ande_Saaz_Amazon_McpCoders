import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env.js';
import type { AudioStorageService, PresignedUploadResult } from './storageInterface.js';

/**
 * Private Amazon S3 audio storage adapter using AWS SDK for JavaScript v3.
 * Relies on IAM role / environment credentials (never exposed to the frontend).
 */
export class S3AudioStorageService implements AudioStorageService {
  readonly backendName = 'aws-s3' as const;
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(bucket = env.s3Bucket, region = env.awsRegion) {
    this.bucket = bucket;
    this.client = new S3Client({ region });
  }

  async createPresignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSeconds = 900
  ): Promise<PresignedUploadResult> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });
    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: expiresInSeconds,
    });
    return {
      uploadUrl,
      key,
      contentType,
      storageBackend: this.backendName,
    };
  }

  async verifyObjectExists(key: string): Promise<{ exists: boolean; sizeBytes: number }> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
      return {
        exists: true,
        sizeBytes: Number(head.ContentLength || 0),
      };
    } catch (err: unknown) {
      const name = (err as { name?: string })?.name;
      const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
      if (name === 'NotFound' || name === 'NoSuchKey' || status === 404) {
        return { exists: false, sizeBytes: 0 };
      }
      throw err;
    }
  }

  async createPresignedPlaybackUrl(
    key: string,
    expiresInSeconds = 3600
  ): Promise<string | null> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });
    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  async readObjectBuffer(key: string): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
    if (!res.Body) {
      throw new Error(`Audio object '${key}' has an empty body in S3.`);
    }
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async writeObject(
    key: string,
    data: Buffer,
    contentType = 'application/octet-stream'
  ): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
      })
    );
  }

  async deleteObject(key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
    } catch {
      // Best-effort S3 cleanup
    }
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    try {
      const listed = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
        })
      );
      const keys = (listed.Contents || []).map((item) => item.Key).filter(Boolean) as string[];
      await Promise.all(keys.map((k) => this.deleteObject(k)));
    } catch {
      // Best-effort S3 cleanup
    }
  }
}

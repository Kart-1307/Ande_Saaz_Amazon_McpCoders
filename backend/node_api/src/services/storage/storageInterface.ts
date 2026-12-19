export interface PresignedUploadResult {
  uploadUrl: string;
  key: string;
  contentType: string;
  storageBackend: 'aws-s3' | 'local-vault';
}

export interface AudioStorageService {
  readonly backendName: 'aws-s3' | 'local-vault';
  createPresignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSeconds?: number
  ): Promise<PresignedUploadResult>;
  verifyObjectExists(key: string): Promise<{ exists: boolean; sizeBytes: number }>;
  readObjectBuffer?(key: string): Promise<Buffer>;
  writeObject?(key: string, data: Buffer, contentType?: string): Promise<void>;
  createPresignedPlaybackUrl(key: string, expiresInSeconds?: number): Promise<string | null>;
  deleteObject(key: string): Promise<void>;
  deleteByPrefix(prefix: string): Promise<void>;
}

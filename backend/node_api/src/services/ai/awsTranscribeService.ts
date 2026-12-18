import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
  GetTranscriptionJobCommand,
  LanguageCode,
  MediaFormat,
  StartTranscriptionJobCommand,
  TranscribeClient,
} from '@aws-sdk/client-transcribe';
import { env } from '../../config/env.js';
import type { LanguageMode } from '../../types/recipe.js';
import type {
  ITranscriptionService,
  TranscriptionRequest,
  TranscriptionResult,
} from './transcriptionInterface.js';

function resolveMediaFormat(mimeType: string, key: string): MediaFormat {
  const mime = mimeType.split(';')[0].trim().toLowerCase();
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return 'mp4';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('flac')) return 'flac';
  const ext = key.split('.').pop()?.toLowerCase();
  if (ext === 'mp4' || ext === 'm4a') return 'mp4';
  if (ext === 'mp3') return 'mp3';
  if (ext === 'wav') return 'wav';
  if (ext === 'ogg') return 'ogg';
  if (ext === 'flac') return 'flac';
  return 'webm';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class AwsTranscribeService implements ITranscriptionService {
  private readonly transcribeClient: TranscribeClient;
  private readonly s3Client: S3Client;
  private readonly bucket: string;

  constructor(
    bucket = env.s3Bucket,
    region = env.awsRegion,
    private readonly pollIntervalMs = 3000,
    private readonly timeoutMs = 180_000
  ) {
    if (!bucket) {
      throw new Error('AWS_S3_BUCKET must be configured to run live Amazon Transcribe.');
    }
    this.bucket = bucket;
    this.transcribeClient = new TranscribeClient({ region });
    this.s3Client = new S3Client({ region });
  }

  async transcribe(request: TranscriptionRequest): Promise<TranscriptionResult> {
    const suffix = Date.now().toString(36);
    const safeRecipe = request.recipeId.replace(/[^a-zA-Z0-9._-]/g, '_');
    const jobName = `andaaz-node-${safeRecipe}-${suffix}`;
    const outputKey = `transcripts/${safeRecipe}-${suffix}.json`;
    const mediaFormat = resolveMediaFormat(request.audioMimeType, request.audioS3Key);

    const startInput =
      request.languageMode === 'auto'
        ? {
            TranscriptionJobName: jobName,
            Media: { MediaFileUri: `s3://${this.bucket}/${request.audioS3Key}` },
            MediaFormat: mediaFormat,
            OutputBucketName: this.bucket,
            OutputKey: outputKey,
            IdentifyMultipleLanguages: true,
            LanguageOptions: ['en-IN', 'ta-IN', 'hi-IN'] as LanguageCode[],
          }
        : {
            TranscriptionJobName: jobName,
            Media: { MediaFileUri: `s3://${this.bucket}/${request.audioS3Key}` },
            MediaFormat: mediaFormat,
            OutputBucketName: this.bucket,
            OutputKey: outputKey,
            LanguageCode: request.languageMode as LanguageCode,
          };

    await this.transcribeClient.send(new StartTranscriptionJobCommand(startInput));

    const deadline = Date.now() + this.timeoutMs;
    let detectedLang: LanguageMode = request.languageMode;

    while (Date.now() < deadline) {
      const statusRes = await this.transcribeClient.send(
        new GetTranscriptionJobCommand({ TranscriptionJobName: jobName })
      );
      const job = statusRes.TranscriptionJob;
      const jobStatus = job?.TranscriptionJobStatus;

      if (jobStatus === 'COMPLETED') {
        if (
          job?.LanguageCode === 'en-IN' ||
          job?.LanguageCode === 'ta-IN' ||
          job?.LanguageCode === 'hi-IN'
        ) {
          detectedLang = job.LanguageCode;
        }
        break;
      }
      if (jobStatus === 'FAILED') {
        throw new Error(job?.FailureReason || 'Amazon Transcribe job failed.');
      }
      await sleep(this.pollIntervalMs);
    }

    const s3Resp = await this.s3Client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: outputKey })
    );
    const jsonText = await s3Resp.Body?.transformToString('utf-8');
    if (!jsonText) {
      throw new Error('Amazon Transcribe produced an empty output file.');
    }

    const parsed = JSON.parse(jsonText) as {
      results?: { transcripts?: Array<{ transcript?: string }> };
    };
    const transcript = (parsed.results?.transcripts?.[0]?.transcript || '').trim();
    if (!transcript) {
      throw new Error(
        'No speech was detected in the recording. Please upload or record a clearer audio clip.'
      );
    }

    return {
      transcript,
      isDemo: false,
      notice: 'Transcribed via Amazon Transcribe (Batch)',
      providerLabel: 'Amazon Transcribe',
      detectedLanguage: detectedLang,
      sampleKey: 'aws-transcribe',
      transcriptS3Key: outputKey,
      transcribeJobName: jobName,
    };
  }
}

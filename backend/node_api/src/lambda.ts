/**
 * AWS Lambda HTTP API adapter skeleton for Andaaz Se TypeScript backend.
 * Uses the exact same repositories and AWS SDK v3 services (S3, DynamoDB, EventBridge).
 * Can be bundled for Lambda with esbuild + serverless-http or API Gateway v2 mapping.
 */
import { createApp, createDefaultDependencies } from './app.js';

const deps = createDefaultDependencies();
export const app = createApp(deps);

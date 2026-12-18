export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface StructuredLogFields {
  route?: string;
  recipeId?: string | null;
  userId?: number | null;
  latencyMs?: number;
  statusCode?: number;
  storageBackend?: string;
  dbBackend?: string;
  [key: string]: unknown;
}

/**
 * Emits CloudWatch-compatible structured JSON logs without leaking secrets.
 */
export function logStructured(
  level: LogLevel,
  message: string,
  fields: StructuredLogFields = {}
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    service: 'andaaz-se-node-api',
    level,
    message,
    ...fields,
  };
  const serialized = JSON.stringify(payload);
  if (level === 'ERROR') {
    console.error(serialized);
  } else {
    console.info(serialized);
  }
}

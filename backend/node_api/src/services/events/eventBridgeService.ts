import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { env } from '../../config/env.js';
import { logStructured } from '../logger.js';

export type WorkflowEventType =
  | 'RecipeAudioUploaded'
  | 'RecipeDemoTranscriptionCompleted'
  | 'RecipeTranscriptionCompleted'
  | 'RecipeDemoExtractionCompleted'
  | 'RecipeReady'
  | 'RecipeUpdated';

/**
 * Publishes workflow lifecycle events to Amazon EventBridge when EVENTBRIDGE_BUS_NAME is configured.
 * Logs cleanly in local development without failing when EventBridge is not configured.
 */
export class EventBridgeService {
  private readonly client: EventBridgeClient | null;
  private readonly busName: string;

  constructor(busName = env.eventBridgeBusName) {
    this.busName = busName;
    this.client = busName
      ? new EventBridgeClient({ region: env.awsRegion })
      : null;
  }

  async publish(
    detailType: WorkflowEventType,
    detail: Record<string, unknown>
  ): Promise<{ dispatched: boolean; bus: string | null }> {
    if (!this.client || !this.busName) {
      logStructured('INFO', `Workflow event (local trace): ${detailType}`, {
        recipeId: typeof detail.recipeId === 'string' ? detail.recipeId : null,
        detailType,
      });
      return { dispatched: false, bus: null };
    }

    try {
      await this.client.send(
        new PutEventsCommand({
          Entries: [
            {
              EventBusName: this.busName,
              Source: 'andaazse.recipes',
              DetailType: detailType,
              Detail: JSON.stringify(detail),
            },
          ],
        })
      );
      return { dispatched: true, bus: this.busName };
    } catch (err) {
      logStructured('WARN', `EventBridge publish skipped (${detailType})`, {
        recipeId: typeof detail.recipeId === 'string' ? detail.recipeId : null,
        detailType,
        error: err instanceof Error ? err.message : 'Unknown EventBridge error',
      });
      return { dispatched: false, bus: this.busName };
    }
  }
}

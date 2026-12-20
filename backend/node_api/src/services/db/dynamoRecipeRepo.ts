import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { env } from '../../config/env.js';
import type { ActivityLogItem, RecipeRecord, RecipeSummary } from '../../types/recipe.js';
import type { ListRecipesFilter, RecipeRepository } from './recipeRepoInterface.js';

/**
 * Amazon DynamoDB repository using AWS SDK for JavaScript v3 DocumentClient.
 * Scopes every item under PK = USER#<userId> so users only access their own recipes.
 */
export class DynamoRecipeRepository implements RecipeRepository {
  readonly backendName = 'dynamodb' as const;
  private readonly docClient: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(tableName = env.dynamoTable, region = env.awsRegion) {
    this.tableName = tableName;
    const rawClient = new DynamoDBClient({ region });
    this.docClient = DynamoDBDocumentClient.from(rawClient, {
      marshallOptions: { removeUndefinedValues: true },
    });
  }

  private userPk(userId: number): string {
    return `USER#${userId}`;
  }

  private recipeSk(recipeId: string): string {
    return `RECIPE#${recipeId}`;
  }

  private stripKeys(item: Record<string, unknown>): RecipeRecord {
    const { PK: _pk, SK: _sk, GSI1PK: _gpk, GSI1SK: _gsk, ...rest } = item;
    return rest as unknown as RecipeRecord;
  }

  async createRecipe(record: RecipeRecord): Promise<void> {
    const pk = this.userPk(record.userId);
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...record,
          PK: pk,
          SK: this.recipeSk(record.recipeId),
          GSI1PK: pk,
          GSI1SK: `${record.createdAt}#${record.recipeId}`,
        },
      })
    );
  }

  async getRecipe(userId: number, recipeId: string): Promise<RecipeRecord | null> {
    const resp = await this.docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: {
          PK: this.userPk(userId),
          SK: this.recipeSk(recipeId),
        },
      })
    );
    if (!resp.Item) return null;
    return this.stripKeys(resp.Item);
  }

  async updateRecipe(
    userId: number,
    recipeId: string,
    patch: Partial<RecipeRecord>,
    existingRecord?: RecipeRecord
  ): Promise<RecipeRecord | null> {
    const existing = existingRecord ?? (await this.getRecipe(userId, recipeId));
    if (!existing) return null;

    const updated: RecipeRecord = {
      ...existing,
      ...patch,
      userId,
      recipeId,
      updatedAt: patch.updatedAt || new Date().toISOString(),
    };

    const entries = Object.entries(updated).filter(
      ([k, v]) => !['PK', 'SK', 'GSI1PK', 'GSI1SK'].includes(k) && v !== undefined
    );
    const exprNames: Record<string, string> = {};
    const exprValues: Record<string, unknown> = {};
    const assignments: string[] = [];

    entries.forEach(([key, value], idx) => {
      const nameKey = `#f${idx}`;
      const valKey = `:v${idx}`;
      exprNames[nameKey] = key;
      exprValues[valKey] = value;
      assignments.push(`${nameKey} = ${valKey}`);
    });

    await this.docClient.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: {
          PK: this.userPk(userId),
          SK: this.recipeSk(recipeId),
        },
        UpdateExpression: `SET ${assignments.join(', ')}`,
        ExpressionAttributeNames: exprNames,
        ExpressionAttributeValues: exprValues,
      })
    );

    return updated;
  }

  async listRecipes(filter: ListRecipesFilter): Promise<RecipeSummary[]> {
    const resp = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI1-ByCreatedAt',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: {
          ':pk': this.userPk(filter.userId),
        },
        ScanIndexForward: filter.sort === 'oldest',
        Limit: Math.min(100, Math.max(1, filter.limit || 50)),
      })
    );

    let items = (resp.Items || [])
      .filter((item) => typeof item.SK === 'string' && item.SK.startsWith('RECIPE#'))
      .map((raw) => {
        const rec = this.stripKeys(raw);
        const structured = rec.structuredRecipe;
        const ingredients = structured?.ingredients || [];
        return {
          recipeId: rec.recipeId,
          userId: rec.userId,
          familyId: rec.familyId,
          status: rec.status,
          title: rec.title || structured?.dishName || 'Untitled Family Recipe',
          speakerName: rec.speakerName || 'Family Elder',
          category: rec.category || 'Other Family Classics',
          languageMode: rec.languageMode || 'en-IN',
          dishName: structured?.dishName ?? null,
          summary: structured?.summary ?? null,
          imageS3Key: rec.imageS3Key ?? null,
          ingredientCount: ingredients.length,
          vagueIngredientCount: ingredients.filter((i) => i.isVague).length,
          stepCount: structured?.steps?.length ?? 0,
          isDemoTranscription: Boolean(rec.isDemoTranscription),
          createdAt: rec.createdAt,
          updatedAt: rec.updatedAt,
        } satisfies RecipeSummary;
      });

    if (filter.category && filter.category !== 'ALL') {
      items = items.filter((item) => item.category === filter.category);
    }
    if (filter.language && filter.language !== 'ALL') {
      items = items.filter((item) => item.languageMode === filter.language);
    }
    if (filter.search?.trim()) {
      const q = filter.search.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.speakerName.toLowerCase().includes(q) ||
          (item.summary || '').toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      );
    }
    if (filter.sort === 'title') {
      items.sort((a, b) => a.title.localeCompare(b.title));
    }

    return items;
  }

  async deleteRecipe(userId: number, recipeId: string): Promise<boolean> {
    const existing = await this.getRecipe(userId, recipeId);
    if (!existing) return false;
    await this.docClient.send(
      new DeleteCommand({
        TableName: this.tableName,
        Key: {
          PK: this.userPk(userId),
          SK: this.recipeSk(recipeId),
        },
      })
    );
    return true;
  }

  async logActivity(item: ActivityLogItem): Promise<void> {
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...item,
          PK: `ACTIVITY#${item.userId}`,
          SK: `${item.createdAt}#${item.activityId}`,
        },
      })
    );
  }

  async listActivity(userId: number, limit = 15): Promise<ActivityLogItem[]> {
    const resp = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: {
          ':pk': `ACTIVITY#${userId}`,
        },
        ScanIndexForward: false,
        Limit: Math.min(50, Math.max(1, limit)),
      })
    );
    return (resp.Items || []).map((raw) => {
      const { PK: _pk, SK: _sk, ...rest } = raw;
      return rest as unknown as ActivityLogItem;
    });
  }
}

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from '../../config/env.js';
import type { ActivityLogItem, RecipeRecord, RecipeSummary } from '../../types/recipe.js';
import type { ListRecipesFilter, RecipeRepository } from './recipeRepoInterface.js';

/**
 * Local SQLite persistence adapter (uses data/andaaz-se.db) when DynamoDB is not configured.
 * Allows real user-scoped CRUD persistence out of the box in local development.
 */
export class SqliteRecipeRepository implements RecipeRepository {
  readonly backendName = 'sqlite' as const;
  private readonly dbPath: string;

  constructor(dbPath = env.authDbPath) {
    this.dbPath = dbPath;
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.initSchema();
  }

  private open(): DatabaseSync {
    return new DatabaseSync(this.dbPath);
  }

  private initSchema(): void {
    const db = this.open();
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS recipes (
          recipe_id TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL,
          family_id TEXT NOT NULL,
          status TEXT NOT NULL,
          title TEXT,
          speaker_name TEXT NOT NULL,
          category TEXT NOT NULL,
          language_mode TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_recipes_user_created ON recipes(user_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS activity_logs (
          activity_id TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL,
          recipe_id TEXT,
          action TEXT NOT NULL,
          title TEXT NOT NULL,
          detail TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_activity_user_created ON activity_logs(user_id, created_at DESC);
      `);
    } finally {
      db.close();
    }
  }

  async createRecipe(record: RecipeRecord): Promise<void> {
    const db = this.open();
    try {
      db.prepare(
        `INSERT INTO recipes (
          recipe_id, user_id, family_id, status, title, speaker_name,
          category, language_mode, payload_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.recipeId,
        record.userId,
        record.familyId,
        record.status,
        record.title,
        record.speakerName,
        record.category,
        record.languageMode,
        JSON.stringify(record),
        record.createdAt,
        record.updatedAt
      );
    } finally {
      db.close();
    }
  }

  async getRecipe(userId: number, recipeId: string): Promise<RecipeRecord | null> {
    const db = this.open();
    try {
      const row = db
        .prepare('SELECT payload_json FROM recipes WHERE recipe_id = ? AND user_id = ?')
        .get(recipeId, userId) as { payload_json: string } | undefined;
      if (!row) return null;
      return JSON.parse(row.payload_json) as RecipeRecord;
    } finally {
      db.close();
    }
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

    const db = this.open();
    try {
      db.prepare(
        `UPDATE recipes
         SET status = ?, title = ?, speaker_name = ?, category = ?, language_mode = ?,
             payload_json = ?, updated_at = ?
         WHERE recipe_id = ? AND user_id = ?`
      ).run(
        updated.status,
        updated.title,
        updated.speakerName,
        updated.category,
        updated.languageMode,
        JSON.stringify(updated),
        updated.updatedAt,
        recipeId,
        userId
      );
      return updated;
    } finally {
      db.close();
    }
  }

  async listRecipes(filter: ListRecipesFilter): Promise<RecipeSummary[]> {
    const db = this.open();
    try {
      const orderBy =
        filter.sort === 'oldest' ? 'created_at ASC' : 'created_at DESC';
      const rows = db
        .prepare(
          `SELECT payload_json FROM recipes WHERE user_id = ? ORDER BY ${orderBy} LIMIT ?`
        )
        .all(filter.userId, Math.min(100, Math.max(1, filter.limit || 50))) as Array<{
        payload_json: string;
      }>;

      let items = rows.map((row) => {
        const rec = JSON.parse(row.payload_json) as RecipeRecord;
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
    } finally {
      db.close();
    }
  }

  async deleteRecipe(userId: number, recipeId: string): Promise<boolean> {
    const db = this.open();
    try {
      const result = db
        .prepare('DELETE FROM recipes WHERE recipe_id = ? AND user_id = ?')
        .run(recipeId, userId);
      return result.changes > 0;
    } finally {
      db.close();
    }
  }

  async logActivity(item: ActivityLogItem): Promise<void> {
    const db = this.open();
    try {
      db.prepare(
        `INSERT INTO activity_logs (
          activity_id, user_id, recipe_id, action, title, detail, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        item.activityId,
        item.userId,
        item.recipeId ?? null,
        item.action,
        item.title,
        item.detail,
        item.createdAt
      );
    } finally {
      db.close();
    }
  }

  async listActivity(userId: number, limit = 15): Promise<ActivityLogItem[]> {
    const db = this.open();
    try {
      const rows = db
        .prepare(
          `SELECT activity_id, user_id, recipe_id, action, title, detail, created_at
           FROM activity_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
        )
        .all(userId, Math.min(50, Math.max(1, limit))) as Array<{
        activity_id: string;
        user_id: number;
        recipe_id: string | null;
        action: ActivityLogItem['action'];
        title: string;
        detail: string;
        created_at: string;
      }>;
      return rows.map((r) => ({
        activityId: r.activity_id,
        userId: r.user_id,
        recipeId: r.recipe_id,
        action: r.action,
        title: r.title,
        detail: r.detail,
        createdAt: r.created_at,
      }));
    } finally {
      db.close();
    }
  }
}

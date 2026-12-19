import type { ActivityLogItem, RecipeRecord, RecipeSummary } from '../../types/recipe.js';

export interface ListRecipesFilter {
  userId: number;
  limit?: number;
  search?: string;
  category?: string;
  language?: string;
  sort?: 'newest' | 'oldest' | 'title';
}

export interface RecipeRepository {
  readonly backendName: 'dynamodb' | 'sqlite';
  createRecipe(record: RecipeRecord): Promise<void>;
  getRecipe(userId: number, recipeId: string): Promise<RecipeRecord | null>;
  updateRecipe(
    userId: number,
    recipeId: string,
    patch: Partial<RecipeRecord>,
    existingRecord?: RecipeRecord
  ): Promise<RecipeRecord | null>;
  listRecipes(filter: ListRecipesFilter): Promise<RecipeSummary[]>;
  deleteRecipe(userId: number, recipeId: string): Promise<boolean>;
  logActivity(item: ActivityLogItem): Promise<void>;
  listActivity(userId: number, limit?: number): Promise<ActivityLogItem[]>;
}

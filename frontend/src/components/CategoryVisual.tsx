import { UtensilsCrossed } from 'lucide-react';
import type { Ingredient, RecipeCategory } from '../types/recipe';

export interface RecipeVisualMeta {
  badgeClass: string;
  image: string | null;
  accent: string;
}

export const CATEGORY_META: Record<RecipeCategory, RecipeVisualMeta> = {
  'Curries & Gravies': {
    badgeClass: 'bg-terracotta/10 text-terracotta-dark border-terracotta/25',
    image: null,
    accent: 'from-terracotta/25 via-turmeric/15 to-parchment',
  },
  'Sweets & Halwa': {
    badgeClass: 'bg-turmeric-soft text-tamarind border-turmeric/40',
    image: null,
    accent: 'from-turmeric/30 via-terracotta/15 to-parchment',
  },
  'Dal & Lentils': {
    badgeClass: 'bg-turmeric-soft text-terracotta-dark border-turmeric/35',
    image: null,
    accent: 'from-turmeric/25 via-cardamom/15 to-parchment',
  },
  'Breakfast & Snacks': {
    badgeClass: 'bg-cardamom-soft text-cardamom border-cardamom/30',
    image: null,
    accent: 'from-cardamom/25 via-turmeric/15 to-parchment',
  },
  'Beverages & Filter Coffee': {
    badgeClass: 'bg-parchment-deep text-tamarind border-clay',
    image: null,
    accent: 'from-tamarind/20 via-turmeric/20 to-parchment',
  },
  'Pickles & Chutneys': {
    badgeClass: 'bg-terracotta/10 text-terracotta border-terracotta/25',
    image: null,
    accent: 'from-terracotta/25 via-cardamom/15 to-parchment',
  },
  'Rice & Biryani': {
    badgeClass: 'bg-turmeric-soft text-tamarind border-turmeric/35',
    image: null,
    accent: 'from-turmeric/25 via-terracotta/20 to-parchment',
  },
  'Other Family Classics': {
    badgeClass: 'bg-cardamom-soft text-cardamom border-cardamom/25',
    image: null,
    accent: 'from-cardamom/20 via-parchment-deep to-parchment',
  },
};

export function getCategoryMeta(category?: RecipeCategory | string): RecipeVisualMeta {
  if (category && category in CATEGORY_META) {
    return CATEGORY_META[category as RecipeCategory];
  }
  return CATEGORY_META['Other Family Classics'];
}

/**
 * Returns only the live S3 presigned image URL generated from the voice note (never pre-stored stock images).
 */
export function getRecipeVisual(
  category?: RecipeCategory | string,
  _title?: string | null,
  _ingredients?: Array<Pick<Ingredient, 'name'>>,
  preferredImageUrl?: string | null
): RecipeVisualMeta {
  const base = getCategoryMeta(category);
  if (preferredImageUrl && preferredImageUrl.trim()) {
    return { ...base, image: preferredImageUrl.trim() };
  }
  return base;
}

interface DishCoverVisualProps {
  src: string | null;
  alt: string;
  category?: string;
  accent?: string;
  className?: string;
}

export function DishCoverVisual({
  src,
  alt,
  category,
  accent = 'from-terracotta/20 via-turmeric/15 to-parchment',
  className = 'h-full w-full object-cover',
}: DishCoverVisualProps) {
  if (src) {
    return <img src={src} alt={alt} className={className} />;
  }

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${accent} p-4 text-center`}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-clay/80 bg-[#FFFDF8]/90 text-terracotta shadow-sm">
        <UtensilsCrossed className="h-5 w-5" />
      </div>
      <span className="mt-2 line-clamp-1 max-w-[90%] font-serif text-sm font-bold text-tamarind">
        {alt}
      </span>
      {category && (
        <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-tamarind-muted">
          {category}
        </span>
      )}
    </div>
  );
}

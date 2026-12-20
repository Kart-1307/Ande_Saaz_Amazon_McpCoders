import type { RecipeCategory } from '../types/recipe';

export interface CategoryStyleMeta {
  badgeClass: string;
  accent: string;
  stripeClass: string;
}

export const CATEGORY_META: Record<RecipeCategory, CategoryStyleMeta> = {
  'Curries & Gravies': {
    badgeClass: 'bg-terracotta/10 text-terracotta-dark border-terracotta/25',
    accent: 'from-terracotta/25 via-turmeric/15 to-parchment',
    stripeClass: 'bg-terracotta',
  },
  'Sweets & Halwa': {
    badgeClass: 'bg-turmeric-soft text-tamarind border-turmeric/40',
    accent: 'from-turmeric/30 via-terracotta/15 to-parchment',
    stripeClass: 'bg-turmeric',
  },
  'Dal & Lentils': {
    badgeClass: 'bg-turmeric-soft text-terracotta-dark border-turmeric/35',
    accent: 'from-turmeric/25 via-cardamom/15 to-parchment',
    stripeClass: 'bg-turmeric',
  },
  'Breakfast & Snacks': {
    badgeClass: 'bg-cardamom-soft text-cardamom border-cardamom/30',
    accent: 'from-cardamom/25 via-turmeric/15 to-parchment',
    stripeClass: 'bg-cardamom',
  },
  'Beverages & Filter Coffee': {
    badgeClass: 'bg-parchment-deep text-tamarind border-clay',
    accent: 'from-tamarind/20 via-turmeric/20 to-parchment',
    stripeClass: 'bg-tamarind',
  },
  'Pickles & Chutneys': {
    badgeClass: 'bg-terracotta/10 text-terracotta border-terracotta/25',
    accent: 'from-terracotta/25 via-cardamom/15 to-parchment',
    stripeClass: 'bg-terracotta',
  },
  'Rice & Biryani': {
    badgeClass: 'bg-turmeric-soft text-tamarind border-turmeric/35',
    accent: 'from-turmeric/25 via-terracotta/20 to-parchment',
    stripeClass: 'bg-turmeric',
  },
  'Other Family Classics': {
    badgeClass: 'bg-cardamom-soft text-cardamom border-cardamom/25',
    accent: 'from-cardamom/20 via-parchment-deep to-parchment',
    stripeClass: 'bg-cardamom',
  },
};

export function getCategoryMeta(category?: RecipeCategory | string): CategoryStyleMeta {
  if (category && category in CATEGORY_META) {
    return CATEGORY_META[category as RecipeCategory];
  }
  return CATEGORY_META['Other Family Classics'];
}

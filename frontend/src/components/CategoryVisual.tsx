import type { RecipeCategory } from '../types/recipe';

export const CATEGORY_META: Record<
  RecipeCategory,
  { badgeClass: string; image: string; accent: string }
> = {
  'Curries & Gravies': {
    badgeClass: 'bg-terracotta/10 text-terracotta-dark border-terracotta/25',
    image:
      'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=80',
    accent: 'from-terracotta/20 to-turmeric/15',
  },
  'Sweets & Halwa': {
    badgeClass: 'bg-turmeric-soft text-tamarind border-turmeric/40',
    image:
      'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=80',
    accent: 'from-turmeric/25 to-terracotta/10',
  },
  'Dal & Lentils': {
    badgeClass: 'bg-turmeric-soft text-terracotta-dark border-turmeric/35',
    image:
      'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=900&q=80',
    accent: 'from-turmeric/20 to-cardamom/15',
  },
  'Breakfast & Snacks': {
    badgeClass: 'bg-cardamom-soft text-cardamom border-cardamom/30',
    image:
      'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=900&q=80',
    accent: 'from-cardamom/20 to-turmeric/15',
  },
  'Beverages & Filter Coffee': {
    badgeClass: 'bg-parchment-deep text-tamarind border-clay',
    image:
      'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=900&q=80',
    accent: 'from-tamarind/15 to-turmeric/20',
  },
  'Pickles & Chutneys': {
    badgeClass: 'bg-terracotta/10 text-terracotta border-terracotta/25',
    image:
      'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=900&q=80',
    accent: 'from-terracotta/20 to-cardamom/15',
  },
  'Rice & Biryani': {
    badgeClass: 'bg-turmeric-soft text-tamarind border-turmeric/35',
    image:
      'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=80',
    accent: 'from-turmeric/20 to-terracotta/20',
  },
  'Other Family Classics': {
    badgeClass: 'bg-cardamom-soft text-cardamom border-cardamom/25',
    image:
      'https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=900&q=80',
    accent: 'from-cardamom/15 to-parchment-deep',
  },
};

export function getCategoryMeta(category?: RecipeCategory | string) {
  if (category && category in CATEGORY_META) {
    return CATEGORY_META[category as RecipeCategory];
  }
  return CATEGORY_META['Other Family Classics'];
}

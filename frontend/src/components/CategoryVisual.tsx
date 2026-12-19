import type { Ingredient, RecipeCategory } from '../types/recipe';

export interface RecipeVisualMeta {
  badgeClass: string;
  image: string;
  accent: string;
}

export const CATEGORY_META: Record<RecipeCategory, RecipeVisualMeta> = {
  'Curries & Gravies': {
    badgeClass: 'bg-terracotta/10 text-terracotta-dark border-terracotta/25',
    image: '/dishes/tomato-rasam.jpg',
    accent: 'from-terracotta/20 to-turmeric/15',
  },
  'Sweets & Halwa': {
    badgeClass: 'bg-turmeric-soft text-tamarind border-turmeric/40',
    image: '/dishes/carrot-halwa.jpg',
    accent: 'from-turmeric/25 to-terracotta/10',
  },
  'Dal & Lentils': {
    badgeClass: 'bg-turmeric-soft text-terracotta-dark border-turmeric/35',
    image: '/dishes/dal-tadka.jpg',
    accent: 'from-turmeric/20 to-cardamom/15',
  },
  'Breakfast & Snacks': {
    badgeClass: 'bg-cardamom-soft text-cardamom border-cardamom/30',
    image: '/dishes/dosa-tiffin.jpg',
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
    image: '/dishes/biryani-rice.jpg',
    accent: 'from-turmeric/20 to-terracotta/20',
  },
  'Other Family Classics': {
    badgeClass: 'bg-cardamom-soft text-cardamom border-cardamom/25',
    image:
      'https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=900&q=80',
    accent: 'from-cardamom/15 to-parchment-deep',
  },
};

const DISH_IMAGE_RULES: Array<{ pattern: RegExp; image: string }> = [
  {
    pattern: /\b(sambar|sambhar|arachuvitta|kadhamba|lentil stew)\b/i,
    image: '/dishes/sambar.jpg',
  },
  {
    pattern:
      /\b(fish curry|meen kuzhambu|meen kulambu|meen curry|machli|prawn curry|prawn masala|fish gravy|seafood curry)\b/i,
    image: '/dishes/fish-curry.jpg',
  },
  {
    pattern: /\b(congee|kanji|porridge|gruel|kool|koozh)\b/i,
    image: '/dishes/tomato-rasam.jpg',
  },
  {
    pattern:
      /\b(meen|vanjaram|fish|seer|pomfret|prawn|shrimp|crab|nandu|nethili|seafood|karuvadu|salmon)\b/i,
    image: '/dishes/meen-fry.jpg',
  },
  {
    pattern: /\b(mutton|goat|lamb|aattu|attukari|kheema|keema)\b/i,
    image: '/dishes/mutton-kuzhambu.jpg',
  },
  {
    pattern: /\b(dal|daal|dhal|paruppu|kootu|lentil|toor dal|moong|masoor|chana dal)\b/i,
    image: '/dishes/dal-tadka.jpg',
  },
  {
    pattern:
      /\b(halwa|gajar|carrot|kesari|payasam|kheer|laddu|ladoo|barfi|mysore pak|gulab|sweet)\b/i,
    image: '/dishes/carrot-halwa.jpg',
  },
  {
    pattern: /\b(noodle|noodles|hakka|chowmein|maggi|pasta|ramen|semiya|vermicelli)\b/i,
    image: '/dishes/masala-noodles.jpg',
  },
  {
    pattern: /\b(rasam|kuzhambu|kulambu|thakkali|tomato soup|tamarind|puli|kurma|gravy|curry)\b/i,
    image: '/dishes/tomato-rasam.jpg',
  },
  {
    pattern: /\b(dosa|dosai|idli|vada|vadai|pongal|upma|poha|uthappam|appam|poori|paratha)\b/i,
    image: '/dishes/dosa-tiffin.jpg',
  },
  {
    pattern: /\b(biryani|biriyani|pulao|pulav|fried rice|lemon rice|curd rice|tamarind rice)\b/i,
    image: '/dishes/biryani-rice.jpg',
  },
  {
    pattern: /\b(coffee|kaapi|filter coffee|decoction|chai|tea|masala chai|buttermilk|lassi)\b/i,
    image:
      'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=900&q=80',
  },
];

const DIVERSE_FALLBACK_IMAGES = [
  '/dishes/sambar.jpg',
  '/dishes/fish-curry.jpg',
  '/dishes/mutton-kuzhambu.jpg',
  '/dishes/dal-tadka.jpg',
  '/dishes/dosa-tiffin.jpg',
  '/dishes/biryani-rice.jpg',
  '/dishes/tomato-rasam.jpg',
  '/dishes/masala-noodles.jpg',
  '/dishes/carrot-halwa.jpg',
  '/dishes/meen-fry.jpg',
];

function hashText(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getCategoryMeta(category?: RecipeCategory | string): RecipeVisualMeta {
  if (category && category in CATEGORY_META) {
    return CATEGORY_META[category as RecipeCategory];
  }
  return CATEGORY_META['Other Family Classics'];
}

/**
 * Resolves a dish-specific image by inspecting recipe title and ingredients first,
 * so distinct dishes in the same/default category show unique culinary photography.
 */
export function getRecipeVisual(
  category?: RecipeCategory | string,
  title?: string | null,
  ingredients?: Array<Pick<Ingredient, 'name'>>,
  preferredImageUrl?: string | null
): RecipeVisualMeta {
  const base = getCategoryMeta(category);
  if (preferredImageUrl && preferredImageUrl.trim()) {
    return { ...base, image: preferredImageUrl };
  }
  const searchCorpus = [
    title || '',
    ...(ingredients || []).slice(0, 6).map((i) => i.name),
  ]
    .join(' ')
    .trim();

  if (searchCorpus) {
    for (const rule of DISH_IMAGE_RULES) {
      if (rule.pattern.test(searchCorpus)) {
        return { ...base, image: rule.image };
      }
    }
  }

  if ((!category || category === 'Other Family Classics') && title && title.trim()) {
    const idx = hashText(title.trim().toLowerCase()) % DIVERSE_FALLBACK_IMAGES.length;
    return { ...base, image: DIVERSE_FALLBACK_IMAGES[idx] };
  }

  return base;
}

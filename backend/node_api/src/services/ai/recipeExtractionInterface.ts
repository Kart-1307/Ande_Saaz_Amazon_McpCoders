import type {
  BilingualGloss,
  LanguageMode,
  RecipeCategory,
  StructuredRecipe,
} from '../../types/recipe.js';

export interface ExtractionRequest {
  transcript: string;
  titleHint?: string | null;
  speakerName: string;
  languageMode: LanguageMode;
  category: RecipeCategory;
  sampleKey?: string;
}

export interface ExtractionResult {
  structuredRecipe: StructuredRecipe;
  isDemo: boolean;
  notice: string;
}

export interface ClarificationMergeOptions {
  originalTranscript?: string;
  languageMode?: LanguageMode;
}

/**
 * Modular AI extraction & verification interface.
 */
export interface IRecipeExtractionService {
  extract(request: ExtractionRequest): Promise<ExtractionResult>;
  mergeClarification(
    existing: StructuredRecipe,
    clarificationTranscript: string,
    options?: ClarificationMergeOptions
  ): Promise<ExtractionResult>;
}

const DEMO_RECIPES_BY_SAMPLE: Record<string, StructuredRecipe> = {
  carrot_halwa: {
    dishName: 'Carrot Halwa',
    summary:
      'Traditional slow-cooked carrot dessert prepared with intuitive ghee measurements and sensory roasting cues.',
    ingredients: [
      { name: 'Ghee', spokenQuantity: 'some', isVague: true, provenance: 'explicit' },
      { name: 'Cashews', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Grated carrots', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Milk', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Salt', spokenQuantity: 'a little', isVague: true, provenance: 'explicit' },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Warm some ghee in a heavy pan and roast the cashews until golden.',
        sensoryCues: ['Visual: cashews turn golden'],
        explicitTiming: null,
        provenance: 'explicit',
      },
      {
        stepNumber: 2,
        instruction: 'Add the grated carrots and sauté gently until the raw smell disappears.',
        sensoryCues: ['Aroma: raw carrot smell goes away'],
        explicitTiming: 'a few minutes (approx)',
        provenance: 'explicit',
      },
      {
        stepNumber: 3,
        instruction: 'Pour in the milk and add a little salt to balance the natural sweetness.',
        sensoryCues: ['Taste: balanced sweetness'],
        explicitTiming: null,
        provenance: 'explicit',
      },
    ],
    cookingTips: [
      'Do not rush sautéing the grated carrots; wait until the raw smell turns nutty before adding milk.',
      'A tiny pinch of salt sharpens the richness of ghee and milk.',
    ],
    culturalExpressions: [
      {
        phrase: 'until the raw smell goes away',
        meaning: 'Cook until moisture evaporates and the sharp raw carrot scent becomes sweet and nutty.',
      },
      {
        phrase: 'some ghee',
        meaning: 'Enough ghee to generously coat the cashews and carrots without pooling excessively.',
      },
    ],
    aiOrganizedNotes: [
      'Demo extraction preserved "some", "a little", and "a few minutes" verbatim without inventing numeric cups or grams.',
    ],
    missingInformation: [
      'Exact quantity of carrots, milk, cashews, and ghee was not stated.',
      'Sweetener (sugar or jaggery) was implied by "balance the sweetness" but never named or measured.',
      'Stove heat level and final reduction consistency were not specified.',
    ],
  },
  filter_coffee: {
    dishName: 'Brass Filter Coffee (Kaapi)',
    summary:
      'South Indian decoction coffee brewed slowly in a traditional brass filter with frothy boiled milk.',
    ingredients: [
      { name: 'Filter coffee powder', spokenQuantity: 'konjam', isVague: true, provenance: 'explicit' },
      { name: 'Boiling hot water', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Boiled milk', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Sugar', spokenQuantity: 'as needed', isVague: true, provenance: 'explicit' },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Add konjam coffee powder into the upper brass filter chamber and press lightly with the plunger.',
        sensoryCues: ['Touch: gentle press, not packed tight'],
        explicitTiming: null,
        provenance: 'explicit',
      },
      {
        stepNumber: 2,
        instruction: 'Pour boiling hot water on top and cover until the thick first decoction drips down.',
        sensoryCues: ['Visual: thick dark decoction collects below'],
        explicitTiming: null,
        provenance: 'explicit',
      },
      {
        stepNumber: 3,
        instruction: 'Combine the first decoction with frothy boiled milk and sugar as needed.',
        sensoryCues: ['Texture: frothy milk foam on top'],
        explicitTiming: null,
        provenance: 'explicit',
      },
    ],
    cookingTips: [
      'Press the plunger gently — pressing too hard stops water from dripping through.',
      'Use only the first thick decoction for the richest aroma.',
    ],
    culturalExpressions: [
      {
        phrase: 'konjam',
        meaning: 'Tamil expression meaning "a little / a modest amount" judged by eye for the filter cup size.',
      },
      {
        phrase: 'first decoction',
        meaning: 'The concentrated first brew collected before adding any second pour of hot water.',
      },
    ],
    bilingualGlosses: [
      {
        originalPhrase: 'கொஞ்சம் (konjam)',
        englishMeaning: 'A little / modest spoonful based on filter size',
        language: 'ta-IN',
      },
    ],
    aiOrganizedNotes: [
      'Preserved "konjam" and "as needed" verbatim instead of substituting spoon counts.',
    ],
    missingInformation: [
      'Coffee-to-chicory blend ratio was not stated.',
      'Steeping wait time for the decoction was not specified.',
      'Proportion of decoction to boiled milk was not given.',
    ],
  },
  rasam_tamil_english: {
    dishName: 'Milagu Jeera Rasam',
    summary:
      'Aromatic pepper-cumin tamarind rasam brought just to a gentle froth without boiling over.',
    ingredients: [
      { name: 'Tamarind', spokenQuantity: 'small lemon sized ball', isVague: true, provenance: 'explicit' },
      { name: 'Warm water', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Crushed garlic', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Black pepper & jeera', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Turmeric', spokenQuantity: 'a little', isVague: true, provenance: 'explicit' },
      { name: 'Curry leaves', spokenQuantity: 'oru kai alavu', isVague: true, provenance: 'explicit' },
      { name: 'Mustard seeds & ghee', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Soak a small lemon-sized ball of tamarind in warm water and extract the juice.',
        sensoryCues: ['Visual: rich cloudy tamarind extract'],
        explicitTiming: null,
        provenance: 'explicit',
      },
      {
        stepNumber: 2,
        instruction: 'Add crushed garlic, black pepper, jeera, a little turmeric, and oru kai alavu of curry leaves.',
        sensoryCues: ['Aroma: crushed pepper and garlic infuse the broth'],
        explicitTiming: null,
        provenance: 'explicit',
      },
      {
        stepNumber: 3,
        instruction: 'Simmer until froth rises gently along the edges without letting it boil over, then temper with mustard seeds spluttering in ghee.',
        sensoryCues: ['Visual: froth forms on sides', 'Sound: mustard seeds spluttering'],
        explicitTiming: null,
        provenance: 'explicit',
      },
    ],
    cookingTips: [
      'Take the rasam off the heat the moment foam gathers around the edges — boiling kills the pepper aroma.',
    ],
    culturalExpressions: [
      {
        phrase: 'oru kai alavu',
        meaning: 'Tamil phrase meaning "one handful" — a generous palmful of fresh curry leaves.',
      },
      {
        phrase: 'froth up nicely on the sides',
        meaning: 'Also called "nurai katti varum" — the exact moment just before a rolling boil.',
      },
    ],
    bilingualGlosses: [
      {
        originalPhrase: 'ஒரு கை அளவு (oru kai alavu)',
        englishMeaning: 'One handful (palm-measured)',
        language: 'ta-IN',
      },
    ],
    aiOrganizedNotes: [
      'Preserved "small lemon sized ball", "oru kai alavu", and "a little" verbatim.',
    ],
    missingInformation: [
      'Exact salt quantity was not mentioned.',
      'Tamarind soaking duration and total water volume were not specified.',
    ],
  },
  jeera_tadka_dal: {
    dishName: 'Jeera Tadka Toor Dal',
    summary:
      'Comforting yellow lentils simmered with turmeric and finished with a crackling cumin-ghee tempering.',
    ingredients: [
      { name: 'Toor dal', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Turmeric', spokenQuantity: 'a pinch', isVague: true, provenance: 'explicit' },
      { name: 'Water', spokenQuantity: 'enough', isVague: true, provenance: 'explicit' },
      { name: 'Ghee', spokenQuantity: 'some', isVague: true, provenance: 'explicit' },
      { name: 'Jeera (cumin seeds)', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Hing & dried red chillies', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Wash the toor dal and boil with a pinch of turmeric and enough water until soft and mushy.',
        sensoryCues: ['Texture: dal turns soft and mushy'],
        explicitTiming: null,
        provenance: 'explicit',
      },
      {
        stepNumber: 2,
        instruction: 'Heat some ghee in a tadka pan, add jeera until it crackles nicely, then add hing and dried red chillies and pour over hot dal.',
        sensoryCues: ['Sound: jeera crackles nicely', 'Aroma: toasted cumin and hing'],
        explicitTiming: null,
        provenance: 'explicit',
      },
    ],
    cookingTips: [
      'Pour the tadka immediately while the dal is hot so the ghee carries the aroma through every spoonful.',
    ],
    culturalExpressions: [
      {
        phrase: 'enough water',
        meaning: 'Water roughly 2–3 finger widths above the dal, adjusted visually to desired consistency.',
      },
    ],
    bilingualGlosses: [
      {
        originalPhrase: 'जीरा तड़का (Jeera Tadka)',
        englishMeaning: 'Cumin tempering sizzled in hot ghee',
        language: 'hi-IN',
      },
    ],
    aiOrganizedNotes: [
      'Preserved "a pinch", "enough", and "some" verbatim without inventing cup or teaspoon numbers.',
    ],
    missingInformation: [
      'Salt quantity was not stated.',
      'Whether to use a pressure cooker or open pot (and whistle count) was not specified.',
    ],
  },
  besan_ladoo: {
    dishName: 'Slow-Roasted Besan Ladoo',
    summary:
      'Nutty gram-flour ladoos slow-roasted in ghee until aromatic and shaped while gently warm.',
    ingredients: [
      { name: 'Besan (gram flour)', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Melted ghee', spokenQuantity: 'some', isVague: true, provenance: 'explicit' },
      { name: 'Powdered sugar', spokenQuantity: 'not specified', isVague: true, provenance: 'explicit' },
      { name: 'Cardamom', spokenQuantity: 'a pinch', isVague: true, provenance: 'explicit' },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Slow roast the besan in some melted ghee until the raw smell disappears and it turns aromatic and light golden.',
        sensoryCues: ['Aroma: nutty roasted aroma replaces raw smell', 'Visual: light golden colour'],
        explicitTiming: null,
        provenance: 'explicit',
      },
      {
        stepNumber: 2,
        instruction: 'Remove from stove and let cool until warm to the touch.',
        sensoryCues: ['Touch: warm, not hot'],
        explicitTiming: null,
        provenance: 'explicit',
      },
      {
        stepNumber: 3,
        instruction: 'Mix in powdered sugar and a pinch of cardamom, then shape into round ladoos.',
        sensoryCues: ['Texture: holds shape cleanly when pressed in palm'],
        explicitTiming: null,
        provenance: 'explicit',
      },
    ],
    cookingTips: [
      'Never add powdered sugar while the roasted besan is piping hot, or the sugar will melt and make the mixture runny.',
    ],
    culturalExpressions: [
      {
        phrase: 'warm to the touch',
        meaning: 'Cool enough to comfortably hold in your palm without melting the sugar.',
      },
    ],
    bilingualGlosses: [
      {
        originalPhrase: 'बेसन लड्डू (Besan Ladoo)',
        englishMeaning: 'Sweet roasted chickpea flour spheres',
        language: 'hi-IN',
      },
    ],
    aiOrganizedNotes: [
      'Preserved "some" and "a pinch" verbatim without inventing gram weights.',
    ],
    missingInformation: [
      'Exact ratio of besan, ghee, and powdered sugar was not specified.',
      'Coarseness of besan (fine vs coarse) was not stated.',
    ],
  },
};

export class SimulatedStrandsExtractionService implements IRecipeExtractionService {
  async extract(request: ExtractionRequest): Promise<ExtractionResult> {
    const base =
      (request.sampleKey && DEMO_RECIPES_BY_SAMPLE[request.sampleKey]) ||
      DEMO_RECIPES_BY_SAMPLE.carrot_halwa;

    const dishName = request.titleHint?.trim() || base.dishName;
    const bilingualGlosses: BilingualGloss[] =
      request.languageMode === 'ta-IN' || request.languageMode === 'hi-IN' || request.languageMode === 'auto'
        ? base.bilingualGlosses || []
        : [];

    const structuredRecipe: StructuredRecipe = {
      ...base,
      dishName,
      bilingualGlosses,
      aiOrganizedNotes: [
        ...base.aiOrganizedNotes,
        `Demo simulation prepared for ${request.speakerName} in category "${request.category}".`,
      ],
    };

    return {
      structuredRecipe,
      isDemo: true,
      notice: 'Demo – Simulated AI Extraction (Amazon Bedrock & Strands Agents Ready)',
    };
  }

  async mergeClarification(
    existing: StructuredRecipe,
    clarificationTranscript: string
  ): Promise<ExtractionResult> {
    const updated: StructuredRecipe = {
      ...existing,
      cookingTips: [
        ...existing.cookingTips,
        `Follow-up note (Demo): ${clarificationTranscript}`,
      ],
      aiOrganizedNotes: [
        ...existing.aiOrganizedNotes,
        'Appended follow-up voice clarification in simulated demo mode.',
      ],
    };
    return {
      structuredRecipe: updated,
      isDemo: true,
      notice: 'Demo – Simulated AI Extraction (Amazon Bedrock & Strands Agents Ready)',
    };
  }
}

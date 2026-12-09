import { ITEM_CATEGORIES, env } from '../config/env.js';
import {
  generateEmbedding,
  generateStructuredJson,
  IMAGE_ANALYSIS_SCHEMA,
} from '../services/geminiService.js';

const COLOR_KEYWORDS = [
  'black', 'white', 'silver', 'gray', 'grey', 'blue', 'navy', 'red', 'green',
  'gold', 'yellow', 'purple', 'pink', 'brown', 'tan', 'orange', 'matte', 'transparent',
];

const BRAND_KEYWORDS = [
  'apple', 'sony', 'samsung', 'dell', 'hp', 'lenovo', 'asus', 'bose', 'jbl',
  'nike', 'adidas', 'hydroflask', 'casio', 'logitech', 'anker', 'fossil', 'janSport',
];

const CATEGORY_HINTS = [
  { category: 'Electronics', words: ['phone', 'laptop', 'headphone', 'earbud', 'airpod', 'tablet', 'ipad', 'charger', 'mouse', 'watch', 'calculator', 'camera', 'speaker', 'usb'] },
  { category: 'Identification Cards', words: ['id', 'card', 'passport', 'license', 'badge', 'student'] },
  { category: 'Wallets', words: ['wallet', 'purse', 'cardholder', 'leather', 'bifold'] },
  { category: 'Books', words: ['book', 'textbook', 'notebook', 'journal', 'binder', 'manual'] },
  { category: 'Bags', words: ['bag', 'backpack', 'tote', 'duffel', 'satchel', 'pouch', 'sleeve'] },
  { category: 'Accessories', words: ['keys', 'keychain', 'glasses', 'sunglasses', 'bottle', 'umbrella', 'ring', 'bracelet', 'lanyard'] },
  { category: 'Clothing', words: ['jacket', 'hoodie', 'sweater', 'coat', 'cap', 'hat', 'scarf', 'shoe', 'sneaker'] },
];

function inferFallbackAnalysis({ images = [], hintText = '' }) {
  const combined = `${images.map((i) => i.originalname || '').join(' ')} ${hintText}`.toLowerCase();

  let category = 'Other';
  for (const hint of CATEGORY_HINTS) {
    if (hint.words.some((w) => combined.includes(w))) {
      category = hint.category;
      break;
    }
  }
  if (!ITEM_CATEGORIES.includes(category)) category = 'Other';

  const detectedColors = COLOR_KEYWORDS.filter((c) => combined.includes(c));
  const detectedBrand = BRAND_KEYWORDS.find((b) => combined.includes(b.toLowerCase()));

  const colorLabel = detectedColors.length > 0
    ? detectedColors.map((c) => c.charAt(0).toUpperCase() + c.slice(1)).join(' / ')
    : 'Not determinable from metadata';

  const brandLabel = detectedBrand
    ? detectedBrand.charAt(0).toUpperCase() + detectedBrand.slice(1)
    : 'Unidentifiable';

  const cleanHint = hintText.trim();
  const baseItem = cleanHint
    ? cleanHint.split(/[.,\n]/)[0].slice(0, 60)
    : `${category === 'Other' ? 'Personal' : category.slice(0, -1)} Item`;

  const features = [];
  if (images.length > 0) {
    features.push(`${images.length} uploaded reference image(s) attached`);
  }
  if (detectedColors.length > 0) {
    features.push(`Detected color cue: ${colorLabel}`);
  }
  if (detectedBrand) {
    features.push(`Mentioned brand cue: ${brandLabel}`);
  }
  if (features.length === 0) {
    features.push('Awaiting manual visual review (Gemini API key not configured)');
  }

  const keywordSet = new Set(
    combined
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
      .slice(0, 10)
  );
  keywordSet.add(category.toLowerCase());

  return {
    category,
    item: baseItem,
    color: colorLabel,
    brand: brandLabel,
    features,
    description:
      cleanHint ||
      `Development fallback analysis for uploaded ${category.toLowerCase()} image(s). Configure GEMINI_API_KEY to enable live Gemini Vision inspection.`,
    keywords: Array.from(keywordSet),
    isFallback: true,
    modelUsed: 'dev-heuristic-fallback',
    analyzedAt: new Date(),
  };
}

/**
 * AGENT 1: IMAGE DETECTIVE
 * Analyses uploaded item images using Gemini Vision (gemini-4-hydrogen) and computes
 * multimodal embeddings (gemini-embedding-2) without inventing unseen information.
 */
export async function runImageDetective({ images = [], hintText = '' }) {
  const startedAt = Date.now();
  let analysis = null;
  let embedding = [];

  if (images.length > 0) {
    const inputParts = [
      {
        type: 'text',
        text: [
          'Analyze the uploaded Lost & Found item image(s) and extract structured visual metadata.',
          'CRITICAL RULES:',
          '1. Never invent or guess brand names, serial numbers, or hidden details that are not clearly visible in the image.',
          '2. If a brand/logo is not clearly visible, set brand to "Unidentifiable".',
          '3. Keep features factual and directly observable.',
          hintText ? `User-provided context hint (verify against image, do not blindly copy if contradicted): ${hintText}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
      ...images.slice(0, 4).map((img) => ({
        type: 'image',
        data: img.base64,
        mime_type: img.mimeType || 'image/jpeg',
      })),
    ];

    const geminiRes = await generateStructuredJson({
      model: env.geminiVisionModel,
      systemInstruction:
        'You are Agent 1 (Image Detective) in FindIt AI. Extract strictly observable visual details from lost-and-found item photos.',
      input: inputParts,
      schema: IMAGE_ANALYSIS_SCHEMA,
    });

    if (geminiRes.ok && geminiRes.data) {
      analysis = {
        category: ITEM_CATEGORIES.includes(geminiRes.data.category) ? geminiRes.data.category : 'Other',
        item: geminiRes.data.item || 'Unidentified Item',
        color: geminiRes.data.color || 'Unknown',
        brand: geminiRes.data.brand || 'Unidentifiable',
        features: Array.isArray(geminiRes.data.features) ? geminiRes.data.features.slice(0, 10) : [],
        description: geminiRes.data.description || '',
        keywords: Array.isArray(geminiRes.data.keywords) ? geminiRes.data.keywords.slice(0, 15) : [],
        isFallback: false,
        modelUsed: geminiRes.modelUsed,
        analyzedAt: new Date(),
      };
    }
  }

  if (!analysis) {
    analysis = inferFallbackAnalysis({ images, hintText });
  }

  // Generate multimodal embedding if Gemini is configured
  const embedText = [analysis.category, analysis.item, analysis.color, analysis.brand, analysis.description, hintText]
    .filter(Boolean)
    .join(' | ');

  const embedRes = await generateEmbedding({
    text: embedText,
    images: images.slice(0, 1),
  });
  if (embedRes.ok && Array.isArray(embedRes.embedding)) {
    embedding = embedRes.embedding;
  }

  return {
    agentName: 'Image Detective',
    analysis,
    embedding,
    durationMs: Date.now() - startedAt,
    usedFallback: analysis.isFallback,
  };
}

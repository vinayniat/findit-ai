import { GoogleGenAI } from '@google/genai';
import { env, ITEM_CATEGORIES } from '../config/env.js';

let clientInstance = null;

function getClient() {
  if (!env.geminiApiKey) return null;
  if (!clientInstance) {
    clientInstance = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return clientInstance;
}

export function isGeminiConfigured() {
  return Boolean(env.geminiApiKey);
}

/**
 * Generates structured JSON using Gemini Interactions API (gemini-4-hydrogen).
 */
export async function generateStructuredJson({ systemInstruction, input, schema, model = env.geminiTextModel }) {
  const ai = getClient();
  if (!ai) {
    return { ok: false, reason: 'GEMINI_API_KEY_NOT_CONFIGURED' };
  }

  try {
    const interaction = await ai.interactions.create({
      model,
      system_instruction: systemInstruction,
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const rawText = interaction.output_text || '';
    const parsed = JSON.parse(rawText);
    return {
      ok: true,
      data: parsed,
      modelUsed: model,
    };
  } catch (err) {
    console.warn('[Gemini Service] Structured JSON call failed, using fallback:', err.message);
    return {
      ok: false,
      reason: err.message,
    };
  }
}

/**
 * Generates multimodal or text embeddings via gemini-embedding-2.
 */
export async function generateEmbedding({ text = '', images = [] }) {
  const ai = getClient();
  if (!ai) {
    return { ok: false, embedding: [], reason: 'GEMINI_API_KEY_NOT_CONFIGURED' };
  }

  try {
    const contents = [];
    if (text && text.trim()) {
      contents.push({ text: text.trim() });
    }
    for (const img of images.slice(0, 2)) {
      if (img?.base64 && img?.mimeType) {
        contents.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.base64,
          },
        });
      }
    }

    if (contents.length === 0) {
      return { ok: false, embedding: [], reason: 'EMPTY_EMBEDDING_INPUT' };
    }

    const response = await ai.models.embedContent({
      model: env.geminiEmbeddingModel,
      contents,
    });

    const values = response?.embeddings?.[0]?.values || [];
    return {
      ok: true,
      embedding: values,
      modelUsed: env.geminiEmbeddingModel,
    };
  } catch (err) {
    console.warn('[Gemini Service] EmbedContent failed:', err.message);
    return { ok: false, embedding: [], reason: err.message };
  }
}

export const IMAGE_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    category: {
      type: 'string',
      enum: ITEM_CATEGORIES,
      description: 'Most probable campus lost-and-found category from the allowed list.',
    },
    item: {
      type: 'string',
      description: 'Concise item name based strictly on visible evidence.',
    },
    color: {
      type: 'string',
      description: 'Primary visible color(s).',
    },
    brand: {
      type: 'string',
      description: 'Visible brand/logo if clearly identifiable, otherwise "Unidentifiable".',
    },
    features: {
      type: 'array',
      items: { type: 'string' },
      description: 'List of clearly visible physical characteristics, marks, or accessories.',
    },
    description: {
      type: 'string',
      description: 'Factual, concise visual description without inventing unseen facts.',
    },
    keywords: {
      type: 'array',
      items: { type: 'string' },
      description: 'Searchable keywords derived from visible attributes.',
    },
  },
  required: ['category', 'item', 'color', 'brand', 'features', 'description', 'keywords'],
};

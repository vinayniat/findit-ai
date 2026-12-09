import { z } from 'zod';
import { runImageDetective } from '../agents/imageDetective.js';
import { executeItemSubmissionWorkflow } from '../agents/orchestrator.js';
import { generateCloudinaryUploadSignature } from '../config/cloudinary.js';
import { FOUND_ITEM_STATUSES, ITEM_CATEGORIES } from '../config/env.js';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGES_PER_REPORT, MAX_IMAGE_SIZE_BYTES } from '../middleware/upload.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { saveUploadedImages } from '../services/storageService.js';
import { generateShortId } from '../utils/ids.js';

const preUploadedImageSchema = z.object({
  url: z
    .string()
    .url()
    .refine((u) => u.startsWith('https://res.cloudinary.com/'), 'Invalid Cloudinary image URL'),
  publicId: z.string().trim().min(3).max(240),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES).default('image/jpeg'),
  size: z.number().int().min(1).max(MAX_IMAGE_SIZE_BYTES).optional().default(0),
});

function parsePreUploadedImages(raw, userId) {
  if (!raw) return [];
  let list;
  try {
    list = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    throw Object.assign(new Error('Invalid preUploadedImages JSON format.'), { statusCode: 400 });
  }
  const parsed = z.array(preUploadedImageSchema).max(MAX_IMAGES_PER_REPORT).safeParse(list);
  if (!parsed.success) {
    throw Object.assign(new Error('Invalid pre-uploaded image metadata.'), { statusCode: 400 });
  }
  return parsed.data.map((img) => ({
    url: img.url,
    publicId: img.publicId,
    storagePath: img.publicId,
    mimeType: img.mimeType,
    size: img.size,
    provider: 'cloudinary',
    uploadedBy: userId,
    isPublic: true,
  }));
}

/**
 * Fetches a lightweight resized copy of a verified Cloudinary image URL for Gemini Vision
 * when the browser uploaded directly to Cloudinary (bypassing Vercel's 4.5 MB limit).
 */
async function fetchResizedImageBuffersFromUrls(images = []) {
  const buffers = [];
  for (const img of images.slice(0, 2)) {
    if (!img?.url?.startsWith('https://res.cloudinary.com/')) continue;
    try {
      const optimizedUrl = img.url.includes('/image/upload/')
        ? img.url.replace('/image/upload/', '/image/upload/w_1024,c_limit,q_auto:good,f_jpg/')
        : img.url;
      const resp = await fetch(optimizedUrl, { signal: AbortSignal.timeout(5000) });
      if (!resp.ok) continue;
      const arr = await resp.arrayBuffer();
      buffers.push({
        base64: Buffer.from(arr).toString('base64'),
        mimeType: 'image/jpeg',
        originalname: `${img.publicId || 'image'}.jpg`,
      });
    } catch {
      // Non-fatal: Image Detective falls back cleanly if Cloudinary fetch times out
    }
  }
  return buffers;
}

const lostItemSchema = z.object({
  itemName: z.string().trim().min(2, 'Item name is required').max(120),
  category: z.enum(ITEM_CATEGORIES),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  lastSeenAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Valid last seen date & time is required'),
  location: z.string().trim().min(2, 'Location is required').max(180),
  distinctiveCharacteristics: z.string().trim().min(3, 'Distinctive characteristics are required').max(1000),
  additionalInfo: z.string().trim().max(1000).optional(),
  aiAnalysisOverride: z.string().optional(),
  preUploadedImages: z.union([z.string(), z.array(z.any())]).optional(),
});

const foundItemSchema = z.object({
  itemName: z.string().trim().min(2, 'Item name is required').max(120),
  category: z.enum(ITEM_CATEGORIES),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  foundAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Valid found date & time is required'),
  location: z.string().trim().min(2, 'Found location is required').max(180),
  distinctiveCharacteristics: z.string().trim().min(3, 'Public summary characteristics are required').max(1000),
  privateDetails: z.string().trim().min(5, 'Private verification details are required to protect ownership').max(1500),
  serialOrId: z.string().trim().max(200).optional(),
  hiddenMarkings: z.string().trim().max(500).optional(),
  contents: z.string().trim().max(500).optional(),
  currentItemStatus: z.enum(FOUND_ITEM_STATUSES).default('With Finder'),
  aiAnalysisOverride: z.string().optional(),
  preUploadedImages: z.union([z.string(), z.array(z.any())]).optional(),
});

function parseAiAnalysisOverride(raw) {
  if (!raw) return null;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      category: ITEM_CATEGORIES.includes(parsed.category) ? parsed.category : 'Other',
      item: String(parsed.item || '').slice(0, 120),
      color: String(parsed.color || '').slice(0, 80),
      brand: String(parsed.brand || '').slice(0, 80),
      features: Array.isArray(parsed.features) ? parsed.features.map(String).slice(0, 10) : [],
      description: String(parsed.description || '').slice(0, 1000),
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String).slice(0, 15) : [],
      isFallback: Boolean(parsed.isFallback),
      modelUsed: String(parsed.modelUsed || 'user-reviewed'),
      analyzedAt: new Date(),
    };
  } catch {
    return null;
  }
}

export function getCloudinaryUploadSignature(req, res, next) {
  try {
    const folder = req.body?.folder === 'found-items' ? 'found-items' : 'lost-items';
    const payload = generateCloudinaryUploadSignature({ folder });
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
}

export async function uploadItemImages(req, res, next) {
  try {
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'Please select at least one valid image to upload.' });
    }

    const folder = req.body?.folder === 'found-items' ? 'found-items' : 'lost-items';
    const uploadedImages = await saveUploadedImages(files, folder, req.user._id);

    return res.status(201).json({
      images: uploadedImages,
      count: uploadedImages.length,
    });
  } catch (err) {
    return next(err);
  }
}

export async function analyzeItemImages(req, res, next) {
  try {
    const files = req.files || [];
    const preUploaded = parsePreUploadedImages(req.body?.preUploadedImages, req.user._id);

    if (files.length === 0 && preUploaded.length === 0) {
      return res.status(400).json({ error: 'Please upload at least one image to analyze.' });
    }

    const hintText = String(req.body.hintText || '').slice(0, 500);
    const imageBuffers =
      files.length > 0
        ? files.map((f) => ({
            base64: f.buffer.toString('base64'),
            mimeType: f.mimetype,
            originalname: f.originalname,
          }))
        : await fetchResizedImageBuffersFromUrls(preUploaded);

    const result = await runImageDetective({ images: imageBuffers, hintText });
    return res.json({
      analysis: result.analysis,
      durationMs: result.durationMs,
      usedFallback: result.usedFallback,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createLostItem(req, res, next) {
  try {
    const parsed = lostItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    }

    const files = req.files || [];
    const preUploaded = parsePreUploadedImages(parsed.data.preUploadedImages, req.user._id);
    const uploadedImages =
      files.length > 0
        ? await saveUploadedImages(files, 'lost-items', req.user._id)
        : preUploaded;
    const overrideAnalysis = parseAiAnalysisOverride(parsed.data.aiAnalysisOverride);

    const lostItem = await LostItem.create({
      reportId: generateShortId('LST'),
      reporter: req.user._id,
      itemName: parsed.data.itemName,
      category: parsed.data.category,
      description: parsed.data.description,
      images: uploadedImages,
      lastSeenAt: new Date(parsed.data.lastSeenAt),
      location: parsed.data.location,
      distinctiveCharacteristics: parsed.data.distinctiveCharacteristics,
      additionalInfo: parsed.data.additionalInfo || '',
      ...(overrideAnalysis ? { aiAnalysis: overrideAnalysis } : {}),
    });

    const imageBuffers =
      files.length > 0
        ? files.map((f) => ({
            base64: f.buffer.toString('base64'),
            mimeType: f.mimetype,
            originalname: f.originalname,
          }))
        : await fetchResizedImageBuffersFromUrls(preUploaded);

    const workflow = await executeItemSubmissionWorkflow({
      sourceType: 'lost',
      item: lostItem,
      imageBuffers,
    });

    const freshItem = await LostItem.findById(lostItem._id).populate('reporter', 'name department');
    return res.status(201).json({
      item: freshItem,
      workflow: {
        workflowRunId: workflow.workflowRunId,
        matchesFound: workflow.matches.length,
        topMatches: workflow.matches.slice(0, 5),
        notificationsSent: workflow.notificationsSent,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createFoundItem(req, res, next) {
  try {
    const parsed = foundItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    }

    const files = req.files || [];
    const preUploaded = parsePreUploadedImages(parsed.data.preUploadedImages, req.user._id);
    const uploadedImages =
      files.length > 0
        ? await saveUploadedImages(files, 'found-items', req.user._id)
        : preUploaded;
    const overrideAnalysis = parseAiAnalysisOverride(parsed.data.aiAnalysisOverride);

    const foundItem = await FoundItem.create({
      reportId: generateShortId('FND'),
      reporter: req.user._id,
      itemName: parsed.data.itemName,
      category: parsed.data.category,
      description: parsed.data.description,
      images: uploadedImages,
      foundAt: new Date(parsed.data.foundAt),
      location: parsed.data.location,
      distinctiveCharacteristics: parsed.data.distinctiveCharacteristics,
      privateDetails: parsed.data.privateDetails,
      privateAttributes: {
        serialOrId: parsed.data.serialOrId || '',
        hiddenMarkings: parsed.data.hiddenMarkings || '',
        contents: parsed.data.contents || '',
      },
      currentItemStatus: parsed.data.currentItemStatus,
      ...(overrideAnalysis ? { aiAnalysis: overrideAnalysis } : {}),
    });

    const imageBuffers =
      files.length > 0
        ? files.map((f) => ({
            base64: f.buffer.toString('base64'),
            mimeType: f.mimetype,
            originalname: f.originalname,
          }))
        : await fetchResizedImageBuffersFromUrls(preUploaded);

    const workflow = await executeItemSubmissionWorkflow({
      sourceType: 'found',
      item: foundItem,
      imageBuffers,
    });

    // Return public-safe projection (never expose privateDetails in standard response)
    const freshItem = await FoundItem.findById(foundItem._id).populate('reporter', 'name department');
    return res.status(201).json({
      item: freshItem,
      workflow: {
        workflowRunId: workflow.workflowRunId,
        matchesFound: workflow.matches.length,
        topMatches: workflow.matches.slice(0, 5),
        notificationsSent: workflow.notificationsSent,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function browseItems(req, res, next) {
  try {
    const { type = 'all', category = 'all', status = 'all', q = '', location = '' } = req.query;

    const buildFilter = (isFound) => {
      const filter = { isSuspicious: { $ne: true } };
      if (category && category !== 'all') filter.category = category;
      if (status && status !== 'all') filter.status = status;
      if (location) filter.location = { $regex: String(location), $options: 'i' };
      if (q) {
        const regex = { $regex: String(q), $options: 'i' };
        filter.$or = [
          { itemName: regex },
          { description: regex },
          { location: regex },
          { reportId: regex },
          ...(isFound ? [] : [{ distinctiveCharacteristics: regex }]),
        ];
      }
      return filter;
    };

    const [lostItems, foundItems] = await Promise.all([
      type === 'found'
        ? []
        : LostItem.find(buildFilter(false))
            .sort({ createdAt: -1 })
            .limit(60)
            .populate('reporter', 'name department')
            .lean(),
      type === 'lost'
        ? []
        : FoundItem.find(buildFilter(true))
            .sort({ createdAt: -1 })
            .limit(60)
            // Explicitly exclude private vault fields on public browse
            .select('-privateDetails -privateAttributes -embedding')
            .populate('reporter', 'name department')
            .lean(),
    ]);

    const normalized = [
      ...lostItems.map((i) => ({ ...i, reportType: 'lost' })),
      ...foundItems.map((i) => ({
        ...i,
        reportType: 'found',
        // Redact raw found distinctive characteristics slightly if overly specific, keeping public summary
        privateDetailsRedacted: true,
      })),
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return res.json({ items: normalized, total: normalized.length });
  } catch (err) {
    return next(err);
  }
}

export async function getMyItems(req, res, next) {
  try {
    const [lostItems, foundItems] = await Promise.all([
      LostItem.find({ reporter: req.user._id }).sort({ createdAt: -1 }).lean(),
      FoundItem.find({ reporter: req.user._id }).select('-embedding').sort({ createdAt: -1 }).lean(),
    ]);

    return res.json({ lostItems, foundItems });
  } catch (err) {
    return next(err);
  }
}

export async function getItemByReportId(req, res, next) {
  try {
    const { type, reportId } = req.params;
    const isAdmin = req.user?.role === 'admin';

    if (type === 'lost') {
      const item = await LostItem.findOne({ reportId }).populate('reporter', 'name department').lean();
      if (!item) return res.status(404).json({ error: 'Lost item report not found.' });
      return res.json({ item: { ...item, reportType: 'lost' } });
    }

    if (type === 'found') {
      const query = FoundItem.findOne({ reportId }).populate('reporter', 'name department');
      const item = await query.select(isAdmin ? '+privateDetails +privateAttributes' : '-privateDetails -privateAttributes').lean();
      if (!item) return res.status(404).json({ error: 'Found item report not found.' });
      return res.json({ item: { ...item, reportType: 'found', privateDetailsRedacted: !isAdmin } });
    }

    return res.status(400).json({ error: 'Invalid item type. Must be "lost" or "found".' });
  } catch (err) {
    return next(err);
  }
}

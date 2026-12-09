import { describe, expect, it } from 'vitest';
import {
  classifyConfidence,
  computeDeterministicMatch,
  normalizeWeights,
} from '../src/agents/matchingDetective.js';
import { hasValidImageMagicBytes } from '../src/middleware/upload.js';

describe('Matching Engine & Upload Security Unit Tests', () => {
  it('classifies confidence scores into exact hackathon brackets', () => {
    expect(classifyConfidence(95)).toBe('Excellent Match');
    expect(classifyConfidence(90)).toBe('Excellent Match');
    expect(classifyConfidence(82)).toBe('Strong Match');
    expect(classifyConfidence(75)).toBe('Strong Match');
    expect(classifyConfidence(60)).toBe('Possible Match');
    expect(classifyConfidence(50)).toBe('Possible Match');
    expect(classifyConfidence(49)).toBe('Low Confidence');
  });

  it('normalizes configurable matching weights to sum to 1.0', () => {
    const norm = normalizeWeights({
      imageSimilarity: 60,
      descriptionSimilarity: 50,
      categorySimilarity: 30,
      locationProximity: 30,
      timestampCompatibility: 20,
      distinctiveCharacteristics: 10,
    });
    const sum = Object.values(norm).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 3);
    expect(norm.imageSimilarity).toBeCloseTo(0.3, 3);
  });

  it('scores an identical category, close campus zone, chronological match higher than mismatched items', () => {
    const now = Date.now();
    const lost = {
      itemName: 'Sony Black Wireless Headphones',
      category: 'Electronics',
      description: 'Matte black wireless over-ear headphones in gray zip case',
      location: 'Central Library 3rd Floor',
      lastSeenAt: new Date(now - 5 * 3600 * 1000),
      distinctiveCharacteristics: 'Silver triangle sticker on left earcup',
      aiAnalysis: { color: 'Black', brand: 'Sony', features: ['Over-ear', 'Zip case'] },
    };

    const closeFound = {
      itemName: 'Black Wireless Headphones',
      category: 'Electronics',
      description: 'Matte black over-ear wireless headphones with carrying zip case',
      location: 'Central Library Study Wing',
      foundAt: new Date(now - 3 * 3600 * 1000),
      distinctiveCharacteristics: 'Matte black wireless design',
      aiAnalysis: { color: 'Black', brand: 'Sony', features: ['Over-ear', 'Zip case'] },
    };

    const unrelatedFound = {
      itemName: 'Red Cotton Hoodie',
      category: 'Clothing',
      description: 'Red pullover hoodie size L',
      location: 'Sports Stadium Bleachers',
      foundAt: new Date(now - 200 * 3600 * 1000),
      distinctiveCharacteristics: 'White drawstrings',
      aiAnalysis: { color: 'Red', brand: 'Unidentifiable', features: ['Hoodie'] },
    };

    const strongScore = computeDeterministicMatch(lost, closeFound);
    const lowScore = computeDeterministicMatch(lost, unrelatedFound);

    expect(strongScore.confidenceScore).toBeGreaterThanOrEqual(70);
    expect(lowScore.confidenceScore).toBeLessThan(40);
    expect(strongScore.confidenceScore).toBeGreaterThan(lowScore.confidenceScore);
  });

  it('validates PNG and JPEG magic bytes and rejects spoofed buffers', () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const spoofedPng = Buffer.from('NOT_A_REAL_PNG_FILE_CONTENT');

    expect(hasValidImageMagicBytes(validPng, 'image/png')).toBe(true);
    expect(hasValidImageMagicBytes(spoofedPng, 'image/png')).toBe(false);
  });
});

import { env } from '../config/env.js';
import { generateStructuredJson } from '../services/geminiService.js';

const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      minItems: 3,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          questionId: { type: 'string' },
          prompt: { type: 'string' },
          category: { type: 'string' },
        },
        required: ['questionId', 'prompt', 'category'],
      },
    },
  },
  required: ['questions'],
};

const EVALUATION_SCHEMA = {
  type: 'object',
  properties: {
    overallScore: { type: 'number' },
    recommendation: {
      type: 'string',
      enum: ['Verification Passed', 'Manual Review Required', 'Verification Rejected'],
    },
    summary: { type: 'string' },
    suspiciousFlags: {
      type: 'array',
      items: { type: 'string' },
    },
    perQuestion: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionId: { type: 'string' },
          score: { type: 'number' },
          note: { type: 'string' },
        },
        required: ['questionId', 'score', 'note'],
      },
    },
  },
  required: ['overallScore', 'recommendation', 'summary', 'suspiciousFlags', 'perQuestion'],
};

function buildFallbackQuestions(foundItem) {
  const category = foundItem.category || 'Item';
  const questions = [
    {
      questionId: 'Q1',
      category: 'Hidden Mark',
      prompt: `Describe any specific scratch, sticker, engraving, or distinctive mark on this ${category.toLowerCase()} item that is not obvious in public listings.`,
    },
    {
      questionId: 'Q2',
      category: 'Private Details',
      prompt: 'Specify an identifying detail (such as serial digits, lock-screen/wallpaper, inner lining color, or cardholder label) known only to the owner.',
    },
    {
      questionId: 'Q3',
      category: 'Associated Contents',
      prompt: 'List any accessories, attachments, or contents that were inside or attached to the item when lost.',
    },
    {
      questionId: 'Q4',
      category: 'Context Check',
      prompt: `Confirm the approximate time window and specific spot near "${foundItem.location}" where you believe the item was misplaced.`,
    },
  ];
  return questions;
}

function evaluateAnswersFallback({ questions, answers, foundItem }) {
  const privateCorpus = [
    foundItem.privateDetails || '',
    foundItem.privateAttributes?.serialOrId || '',
    foundItem.privateAttributes?.hiddenMarkings || '',
    foundItem.privateAttributes?.contents || '',
    foundItem.distinctiveCharacteristics || '',
    foundItem.location || '',
  ]
    .join(' ')
    .toLowerCase();

  const privateTokens = new Set(
    privateCorpus
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );

  const suspiciousFlags = [];
  const perQuestion = [];
  let totalScore = 0;

  for (const q of questions) {
    const ans = String(answers[q.questionId] || '').trim();
    const ansLower = ans.toLowerCase();

    if (ans.length < 4 || ['idk', 'dont know', "don't know", 'n/a', 'na', 'none', 'guess'].includes(ansLower)) {
      suspiciousFlags.push(`Vague or empty response on ${q.questionId}`);
      perQuestion.push({ questionId: q.questionId, score: 10, note: 'Insufficient or evasive answer.' });
      totalScore += 10;
      continue;
    }

    const ansTokens = ansLower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);

    const hits = ansTokens.filter((t) => privateTokens.has(t));
    const ratio = privateTokens.size > 0 ? Math.min(1, hits.length / Math.max(2, Math.min(5, ansTokens.length))) : 0.4;
    const score = Math.round(Math.min(95, 25 + ratio * 70));

    perQuestion.push({
      questionId: q.questionId,
      score,
      note: hits.length > 0 ? `Matched ${hits.length} private detail keyword(s).` : 'No direct overlap with private vault tokens; requires human review.',
    });
    totalScore += score;
  }

  const overallScore = Math.round(totalScore / Math.max(1, questions.length));
  let recommendation = 'Manual Review Required';
  if (overallScore >= 72 && suspiciousFlags.length === 0) {
    recommendation = 'Verification Passed';
  } else if (overallScore < 35 || suspiciousFlags.length >= 2) {
    recommendation = 'Verification Rejected';
  }

  return {
    overallScore,
    recommendation,
    summary: `Heuristic verification evaluation scored ${overallScore}/100. Recommended status: ${recommendation}. Administrator review is mandatory before final recovery approval.`,
    suspiciousFlags,
    perQuestion,
    isFallback: true,
  };
}

/**
 * AGENT 3: OWNERSHIP VERIFICATION AGENT
 * Generates 3-5 private verification questions and evaluates claimant answers
 * without ever revealing secret details or autonomously approving final recovery.
 */
export async function generateVerificationQuestions({ lostItem, foundItem }) {
  const startedAt = Date.now();

  if (env.geminiApiKey) {
    const prompt = [
      'Generate 4 targeted ownership verification questions for a claimant trying to recover a Found Item.',
      'STRICT SECURITY RULES:',
      '1. Ask ONLY about details that would help prove ownership based on the private records below.',
      '2. NEVER reveal, hint at, or leak the actual private values/answers inside the question text!',
      '3. Include questions about hidden marks, private contents/accessories, and specific identifying traits.',
      '',
      `Item: ${foundItem.itemName} (${foundItem.category})`,
      `Public Description: ${foundItem.description}`,
      `PRIVATE VAULT DETAILS (DO NOT DISCLOSE IN QUESTIONS): ${foundItem.privateDetails}`,
      `PRIVATE SERIAL/ID: ${foundItem.privateAttributes?.serialOrId || 'None'}`,
      `PRIVATE HIDDEN MARKINGS: ${foundItem.privateAttributes?.hiddenMarkings || 'None'}`,
      `PRIVATE CONTENTS: ${foundItem.privateAttributes?.contents || 'None'}`,
      `Claimant Lost Report Context: ${lostItem?.itemName || ''} - ${lostItem?.distinctiveCharacteristics || ''}`,
    ].join('\n');

    const res = await generateStructuredJson({
      model: env.geminiTextModel,
      systemInstruction:
        'You are Agent 3 (Ownership Verification Agent). Generate non-leading, zero-leak verification questions.',
      input: prompt,
      schema: QUESTIONS_SCHEMA,
    });

    if (res.ok && Array.isArray(res.data?.questions) && res.data.questions.length >= 3) {
      return {
        agentName: 'Ownership Verification Agent',
        questions: res.data.questions.slice(0, 5),
        usedFallback: false,
        durationMs: Date.now() - startedAt,
      };
    }
  }

  return {
    agentName: 'Ownership Verification Agent',
    questions: buildFallbackQuestions(foundItem),
    usedFallback: true,
    durationMs: Date.now() - startedAt,
  };
}

export async function evaluateVerificationAnswers({ questions, answers, foundItem }) {
  const startedAt = Date.now();

  if (env.geminiApiKey) {
    const qaList = questions.map((q) => ({
      questionId: q.questionId,
      question: q.prompt,
      claimantAnswer: answers[q.questionId] || '',
    }));

    const prompt = [
      'Evaluate the claimant answers against the private Found Item vault records.',
      'RULES:',
      '1. Detect contradictions, generic guesses, or suspicious inconsistencies.',
      '2. Recommend "Verification Passed", "Manual Review Required", or "Verification Rejected".',
      '3. Remember: you only recommend; an administrator must approve final legal ownership and recovery.',
      '',
      `Item: ${foundItem.itemName} (${foundItem.category}) | Location: ${foundItem.location}`,
      `Private Details: ${foundItem.privateDetails}`,
      `Private Serial/ID: ${foundItem.privateAttributes?.serialOrId || 'None'}`,
      `Private Hidden Markings: ${foundItem.privateAttributes?.hiddenMarkings || 'None'}`,
      `Private Contents: ${foundItem.privateAttributes?.contents || 'None'}`,
      `Q&A Submission: ${JSON.stringify(qaList)}`,
    ].join('\n');

    const res = await generateStructuredJson({
      model: env.geminiTextModel,
      systemInstruction:
        'You are Agent 3 (Ownership Verification Agent). Strictly and fairly audit claimant answers against private evidence.',
      input: prompt,
      schema: EVALUATION_SCHEMA,
    });

    if (res.ok && res.data) {
      return {
        agentName: 'Ownership Verification Agent',
        evaluation: {
          overallScore: Math.max(0, Math.min(100, Math.round(res.data.overallScore))),
          recommendation: res.data.recommendation,
          summary: res.data.summary,
          suspiciousFlags: res.data.suspiciousFlags || [],
          perQuestion: res.data.perQuestion || [],
          isFallback: false,
        },
        usedFallback: false,
        durationMs: Date.now() - startedAt,
      };
    }
  }

  return {
    agentName: 'Ownership Verification Agent',
    evaluation: evaluateAnswersFallback({ questions, answers, foundItem }),
    usedFallback: true,
    durationMs: Date.now() - startedAt,
  };
}

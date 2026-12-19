import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import {
  buildExtractionPrompt,
  extractionOutputSchema,
  PROMPT_VERSION
} from './extractionSchema.js';
import { callGeminiExtraction } from './providers/gemini.provider.js';
import { callGroqExtraction } from './providers/groq.provider.js';
import { deterministicExtractClaims } from './deterministicExtractor.js';

/**
 * Validates raw provider output with Zod and verifies that every quoted_text
 * actually exists inside the original message so LLM hallucinations are rejected.
 */
export function validateAndSanitizeExtraction(rawOutput, originalMessage) {
  const parsed = extractionOutputSchema.safeParse(rawOutput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    };
  }

  const normalizedMessage = String(originalMessage || '').toLowerCase();
  const validClaims = parsed.data.claims.filter((claim) => {
    const quote = claim.quoted_text.trim();
    return quote.length > 0 && normalizedMessage.includes(quote.toLowerCase());
  });
  const validReferencedIds = (parsed.data.referenced_ids || []).filter((refId) => {
    const candidate = String(refId || '').trim();
    return candidate.length > 0 && normalizedMessage.includes(candidate.toLowerCase());
  });

  return {
    ok: true,
    data: {
      ...parsed.data,
      claims: validClaims,
      referenced_ids: validReferencedIds
    }
  };
}

export async function extractClaimsFromMessage(messageBody, { useLlm = true } = {}) {
  const provider = useLlm ? env.llmProvider : 'none';
  const baseMeta = {
    provider,
    model: provider === 'none' ? 'deterministic-fallback' : env.llmModel,
    promptVersion: PROMPT_VERSION,
    usedFallback: false,
    extractionFailed: false,
    error: null
  };

  if (provider === 'none' || !env.llmApiKey) {
    return {
      extraction: deterministicExtractClaims(messageBody),
      meta: {
        ...baseMeta,
        provider: 'deterministic',
        model: 'deterministic-v1',
        usedFallback: provider !== 'none'
      }
    };
  }

  const { systemPrompt, userPrompt } = buildExtractionPrompt(messageBody);

  try {
    let rawJson;
    if (provider === 'gemini') {
      rawJson = await callGeminiExtraction({
        apiKey: env.llmApiKey,
        model: env.llmModel,
        timeoutMs: env.llmTimeoutMs,
        systemPrompt,
        userPrompt
      });
    } else if (provider === 'groq') {
      rawJson = await callGroqExtraction({
        apiKey: env.llmApiKey,
        model: env.llmModel,
        timeoutMs: env.llmTimeoutMs,
        systemPrompt,
        userPrompt
      });
    } else {
      throw new Error(`Unsupported LLM provider: ${provider}`);
    }

    const validated = validateAndSanitizeExtraction(rawJson, messageBody);
    if (!validated.ok) {
      throw new Error(`Invalid LLM schema output: ${validated.error}`);
    }

    return {
      extraction: validated.data,
      meta: baseMeta
    };
  } catch (err) {
    logger.warn({ provider, err: err.message }, 'LLM extraction failed; using deterministic fallback');
    return {
      extraction: deterministicExtractClaims(messageBody),
      meta: {
        ...baseMeta,
        usedFallback: true,
        extractionFailed: true,
        error: err.message
      }
    };
  }
}

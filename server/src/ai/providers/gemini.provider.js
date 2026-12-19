import { ExternalProviderError } from '../../utils/errors.js';

export async function callGeminiExtraction({ apiKey, model, timeoutMs, systemPrompt, userPrompt }) {
  if (!apiKey) {
    throw new ExternalProviderError('GEMINI_API_KEY is not configured.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!response.ok) {
      throw new ExternalProviderError(`Gemini API returned status ${response.status}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new ExternalProviderError('Gemini API returned empty content.');
    }

    return JSON.parse(rawText);
  } catch (err) {
    if (err instanceof ExternalProviderError) throw err;
    if (err.name === 'AbortError') {
      throw new ExternalProviderError('Gemini API request timed out.');
    }
    throw new ExternalProviderError(`Gemini extraction failed: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

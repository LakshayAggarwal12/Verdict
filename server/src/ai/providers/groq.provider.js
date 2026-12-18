import { ExternalProviderError } from '../../utils/errors.js';

export async function callGroqExtraction({ apiKey, model, timeoutMs, systemPrompt, userPrompt }) {
  if (!apiKey) {
    throw new ExternalProviderError('GROQ_API_KEY is not configured.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });

    if (!response.ok) {
      throw new ExternalProviderError(`Groq API returned status ${response.status}`);
    }

    const data = await response.json();
    const rawText = data?.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new ExternalProviderError('Groq API returned empty content.');
    }

    return JSON.parse(rawText);
  } catch (err) {
    if (err instanceof ExternalProviderError) throw err;
    if (err.name === 'AbortError') {
      throw new ExternalProviderError('Groq API request timed out.');
    }
    throw new ExternalProviderError(`Groq extraction failed: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

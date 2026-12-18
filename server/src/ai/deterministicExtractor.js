/**
 * Deterministic rule-based fallback extractor.
 * Used when LLM_PROVIDER=none or when the external LLM provider fails/returns invalid output.
 * Extracts only verifiable patterns with exact substrings from the customer message.
 */
export function deterministicExtractClaims(messageBody) {
  const text = String(messageBody || '');
  const claims = [];

  const approvalPatterns = [
    {
      regex: /(?:[^.!?\n]*\b(?:manager|supervisor|director|ceo|vp|lead|support lead)\b[^.!?\n]*\b(?:approved|authorized|granted|gave|promised|extended)\b[^.!?\n]*)/gi,
      claimType: 'manager_approval',
      predicate: 'approved_refund_extension'
    },
    {
      regex: /(?:[^.!?\n]*\b(?:extension|exception)\b[^.!?\n]*\b(?:approved|granted|active|valid)\b[^.!?\n]*)/gi,
      claimType: 'exception_claim',
      predicate: 'claims_approved_exception'
    }
  ];

  const seenQuotes = new Set();
  for (const pattern of approvalPatterns) {
    const matches = text.match(pattern.regex) || [];
    for (const rawMatch of matches) {
      const quoted = rawMatch.trim();
      if (!quoted || seenQuotes.has(quoted)) continue;
      seenQuotes.add(quoted);

      const dayMatch = quoted.match(/(\d{1,3})[\s-]*day/i);
      const extensionDays = dayMatch ? Number.parseInt(dayMatch[1], 10) : null;

      const authorityMatch = quoted.match(/\b(manager|supervisor|director|ceo|vp|lead)\b/i);

      claims.push({
        claim_type: pattern.claimType,
        subject: authorityMatch ? authorityMatch[1].toLowerCase() : null,
        predicate: pattern.predicate,
        claimed_value: {
          approved: true,
          ...(extensionDays !== null ? { extension_days: extensionDays } : {})
        },
        quoted_text: quoted,
        confidence: 0.85
      });
    }
  }

  const refMatches = text.match(/\b(?:ORD|TXN|INV|EXC|CASE|REF)-[A-Z0-9-]+\b/gi) || [];
  const referencedIds = Array.from(new Set(refMatches.map((r) => r.toUpperCase())));

  const dateMatches =
    text.match(
      /\b(?:\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi
    ) || [];
  const potentiallyRelevantDates = Array.from(new Set(dateMatches));

  let requestedAction = 'unknown';
  if (/\brefund\b/i.test(text)) requestedAction = 'refund';
  else if (/\breturn\b/i.test(text)) requestedAction = 'return';

  return {
    claims,
    requested_action: requestedAction,
    referenced_ids: referencedIds,
    potentially_relevant_dates: potentiallyRelevantDates
  };
}

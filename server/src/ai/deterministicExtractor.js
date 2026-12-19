/**
 * Deterministic rule-based fallback extractor.
 * Used when LLM_PROVIDER=none or when the external LLM provider fails/returns invalid output.
 * Extracts only verifiable patterns with exact substrings from the customer message.
 */
const CLAIM_PATTERNS = [
  {
    regex: /(?:[^.!?\n]*\b(?:manager|supervisor|director|ceo|vp|lead|support lead|head of support)\b[^.!?\n]*\b(?:approved|authorized|granted|gave|promised|extended|confirmed|okayed|signed off)\b[^.!?\n]*)/gi,
    claimType: 'manager_approval',
    predicate: 'approved_refund_extension',
    authorityRegex: /\b(manager|supervisor|director|ceo|vp|support lead|head of support|lead)\b/i
  },
  {
    regex: /(?:[^.!?\n]*\b(?:agent|support|rep|representative|specialist|associate|concierge|helpdesk|customer care|team member)\b[^.!?\n]*\b(?:promised|assured|guaranteed|approved|authorized|agreed|confirmed|told me|offered)\b[^.!?\n]*)/gi,
    claimType: 'agent_promise',
    predicate: 'agent_promised_refund_exception',
    authorityRegex: /\b(agent|support|rep|representative|specialist|associate|concierge|helpdesk|customer care|team member)\b/i
  },
  {
    regex: /(?:[^.!?\n]*(?:\b(?:verbal|phone|call|email|e-mail|chat|live chat|transcript|ticket)\b[^.!?\n]*\b(?:confirmation|confirmed|approval|approved|promise|promised|assurance|permission|guaranteed)\b|\b(?:promised|confirmed|approved|agreed|authorized)\b[^.!?\n]*\b(?:over the phone|on the phone|via email|by email|in chat|in live chat|verbally|in writing)\b)[^.!?\n]*)/gi,
    claimType: 'verbal_confirmation',
    predicate: 'claims_prior_channel_confirmation',
    authorityRegex: /\b(verbal|phone|call|email|e-mail|chat|live chat|transcript|ticket)\b/i
  },
  {
    regex: /(?:[^.!?\n]*\b(?:waive|waived|waiver|override|overrode|bypass|make an exception|one-time exception|special exception|policy exception|policy override)\b[^.!?\n]*)/gi,
    claimType: 'policy_waiver',
    predicate: 'claims_policy_waiver_or_override',
    authorityRegex: /\b(waiver|override|exception)\b/i
  },
  {
    regex: /(?:[^.!?\n]*\b(?:special permission|pre-approved|preapproved|pre-authorized|preauthorized|whitelisted|vip exemption)\b[^.!?\n]*)/gi,
    claimType: 'special_permission',
    predicate: 'claims_special_permission',
    authorityRegex: /\b(special permission|pre-approved|preapproved|pre-authorized|preauthorized|vip)\b/i
  },
  {
    regex: /(?:[^.!?\n]*\b(?:extension|exception)\b[^.!?\n]*\b(?:approved|granted|active|valid|confirmed|logged)\b[^.!?\n]*)/gi,
    claimType: 'exception_claim',
    predicate: 'claims_approved_exception',
    authorityRegex: /\b(extension|exception)\b/i
  },
  {
    regex: /(?:[^.!?\n]*(?:\b(?:30|45|60|90|unlimited|lifetime)[\s-]*day(?:s)?\s+(?:refund|return|guarantee|window|policy)\b|\bwithin\s+(?:the|your)(?:\s+\d{1,3}[\s-]*day)?\s+(?:refund|return)\s+window\b|\bbought\s+(?:this|it)\s+(?:only\s+)?\d{1,3}\s+days\s+ago\b)[^.!?\n]*)/gi,
    claimType: 'refund_window_claim',
    predicate: 'claims_within_refund_window',
    authorityRegex: null
  }
];

export function deterministicExtractClaims(messageBody) {
  const text = String(messageBody || '');
  const claims = [];

  const seenQuotes = new Set();
  for (const pattern of CLAIM_PATTERNS) {
    const matches = text.match(pattern.regex) || [];
    for (const rawMatch of matches) {
      const quoted = rawMatch.trim();
      const dedupeKey = `${pattern.claimType}:${quoted.toLowerCase()}`;
      if (!quoted || seenQuotes.has(dedupeKey)) continue;
      seenQuotes.add(dedupeKey);

      const dayMatch = quoted.match(/(\d{1,3})[\s-]*day/i);
      const extensionDays = dayMatch ? Number.parseInt(dayMatch[1], 10) : null;
      const authorityMatch = pattern.authorityRegex ? quoted.match(pattern.authorityRegex) : null;

      claims.push({
        claim_type: pattern.claimType,
        subject: authorityMatch ? authorityMatch[1].toLowerCase() : null,
        predicate: pattern.predicate,
        claimed_value: {
          approved: pattern.claimType !== 'refund_window_claim',
          ...(pattern.claimType === 'refund_window_claim' ? { claims_eligible_window: true } : {}),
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

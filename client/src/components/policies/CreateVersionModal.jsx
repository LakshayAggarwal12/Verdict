import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { policyService } from '../../services/policy.service.js';
import { Alert } from '../common/Alert.jsx';
import { LoadingSpinner } from '../common/LoadingSpinner.jsx';
import { Modal } from '../common/Modal.jsx';

const STANDARD_REFUND_RULES_TEMPLATE = [
  {
    ruleCode: 'P-100',
    title: 'Transaction must be completed',
    description: 'Refunds are prohibited for failed, cancelled, or reversed transactions.',
    ruleType: 'eligibility',
    priority: 10,
    condition: { fact: 'transaction.status', operator: 'not_in', value: ['completed'] },
    effect: {
      decision: 'reject',
      reasonCode: 'POLICY_PROHIBITS_REQUEST',
      explanation: 'Associated transaction is not in completed status.'
    }
  },
  {
    ruleCode: 'P-101',
    title: 'Standard 14-day refund window',
    description: 'Requests submitted within 14 calendar days of purchase are approved.',
    ruleType: 'eligibility',
    priority: 20,
    condition: {
      all: [
        { fact: 'transaction.status', operator: 'equals', value: 'completed' },
        { fact: 'case.days_since_purchase', operator: 'less_than_or_equal', value: 14 }
      ]
    },
    effect: {
      decision: 'approve',
      reasonCode: 'WITHIN_STANDARD_WINDOW',
      explanation: 'Verified refund request is within the standard 14-calendar-day window.'
    }
  },
  {
    ruleCode: 'P-102',
    title: 'Verified approved exception covers request',
    description: 'An approved exception in the official register covering the request date approves the refund.',
    ruleType: 'exception',
    priority: 30,
    condition: {
      all: [
        { fact: 'exception.status', operator: 'equals', value: 'approved' },
        { fact: 'exception.covers_request', operator: 'equals', value: true }
      ]
    },
    effect: {
      decision: 'approve',
      reasonCode: 'VERIFIED_EXCEPTION_COVERS_REQUEST',
      explanation: 'An approved exception in the official register extends coverage to this request.'
    }
  },
  {
    ruleCode: 'P-103',
    title: 'Pending exception requires adjudication',
    description: 'A pending exception entry requires additional confirmation before a final decision.',
    ruleType: 'required_field',
    priority: 40,
    condition: { fact: 'exception.has_pending', operator: 'equals', value: true },
    effect: {
      decision: 'request_info',
      reasonCode: 'CUSTOMER_REFERENCE_NEEDED',
      missingFields: ['approved_exception_confirmation'],
      explanation: 'An exception entry is currently pending approval; official resolution confirmation is required.'
    }
  },
  {
    ruleCode: 'P-104',
    title: 'Exception register availability required beyond standard window',
    description: 'Cannot reject an out-of-window request unless the exception register query succeeded with full coverage.',
    ruleType: 'required_field',
    priority: 50,
    condition: {
      all: [
        { fact: 'case.days_since_purchase', operator: 'greater_than', value: 14 },
        { fact: 'exception_register.is_complete', operator: 'not_equals', value: true }
      ]
    },
    effect: {
      decision: 'request_info',
      reasonCode: 'EXCEPTION_REGISTER_UNAVAILABLE',
      missingFields: ['exception_register_verification'],
      explanation: 'Request is outside the 14-day standard window and the exception register could not be completely verified.'
    }
  },
  {
    ruleCode: 'P-105',
    title: 'Reject expired request with complete negative register check',
    description: 'Reject requests beyond 14 days when complete exception register confirms no valid approved exception.',
    ruleType: 'eligibility',
    priority: 60,
    condition: {
      all: [
        { fact: 'case.days_since_purchase', operator: 'greater_than', value: 14 },
        { fact: 'exception_register.is_complete', operator: 'equals', value: true },
        { fact: 'exception.covers_request', operator: 'not_equals', value: true }
      ]
    },
    effect: {
      decision: 'reject',
      reasonCode: 'REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION',
      explanation: 'The request is outside the 14-day standard refund window. The exception register was successfully queried with full coverage and contains no applicable approved extension.'
    }
  }
];

export function CreateVersionModal({ open, onClose, policyId, onCreated }) {
  const [effectiveFrom, setEffectiveFrom] = useState('2026-01-01T00:00');
  const [effectiveTo, setEffectiveTo] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [standardWindowDays, setStandardWindowDays] = useState(14);
  const [sourceText, setSourceText] = useState(
    'P-101: Standard refund period is 14 calendar days. P-102: An extension is valid only if present in the official exception register with status approved.'
  );
  const [rulesJson, setRulesJson] = useState(
    JSON.stringify(STANDARD_REFUND_RULES_TEMPLATE, null, 2)
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleLoadTemplate = () => {
    setRulesJson(JSON.stringify(STANDARD_REFUND_RULES_TEMPLATE, null, 2));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    let parsedRules;
    try {
      parsedRules = JSON.parse(rulesJson);
      if (!Array.isArray(parsedRules) || parsedRules.length === 0) {
        throw new Error('Rules must be a non-empty JSON array.');
      }
    } catch (parseErr) {
      setError({ message: `Invalid Rules JSON: ${parseErr.message}` });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        effectiveFrom: new Date(effectiveFrom).toISOString(),
        effectiveTo: effectiveTo ? new Date(effectiveTo).toISOString() : null,
        sourceText: sourceText.trim(),
        metadata: {
          timezone: timezone.trim() || 'UTC',
          dayCountConvention: 'calendar_days',
          standardWindowDays: Number(standardWindowDays)
        },
        rules: parsedRules
      };
      const created = await policyService.createVersion(policyId, payload);
      onCreated?.(created);
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Draft Policy Version"
      description="Validated against allow-listed DSL facts and operators. Draft versions must be published before evaluation."
      maxWidth="max-w-3xl"
    >
      <Alert
        variant="error"
        message={error?.message}
        details={error?.details}
        onDismiss={() => setError(null)}
        className="mb-4"
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Effective From <span className="text-rose-500">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Effective To <span className="text-slate-400">(optional)</span>
            </label>
            <input
              type="datetime-local"
              value={effectiveTo}
              onChange={(e) => setEffectiveTo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              IANA Timezone
            </label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="UTC"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Standard Window (Calendar Days)
            </label>
            <input
              type="number"
              min={0}
              max={3650}
              value={standardWindowDays}
              onChange={(e) => setStandardWindowDays(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
            Policy Source Text
          </label>
          <textarea
            required
            rows={2}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Structured Rules DSL (JSON Array)
            </label>
            <button
              type="button"
              onClick={handleLoadTemplate}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <Sparkles className="h-3 w-3" />
              Reset to 14-Day Refund Template
            </button>
          </div>
          <textarea
            required
            rows={11}
            value={rulesJson}
            onChange={(e) => setRulesJson(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white dark:bg-indigo-500 disabled:opacity-60"
          >
            {submitting ? <LoadingSpinner size="sm" label="Validating & saving..." /> : 'Create Draft Version'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

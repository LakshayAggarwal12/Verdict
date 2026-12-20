import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileText,
  History,
  MessageSquarePlus,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { caseService } from '../../services/case.service.js';
import { exceptionService } from '../../services/exception.service.js';
import { transactionService } from '../../services/transaction.service.js';
import { formatCurrencyMinor, formatDateTime } from '../../utils/formatters.js';
import { Alert } from '../../components/common/Alert.jsx';
import {
  CaseStatusBadge,
  DecisionBadge,
  VerificationBadge
} from '../../components/common/Badge.jsx';
import { HelpTip } from '../../components/common/HelpTip.jsx';
import { LoadingScreen, LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';

export function CaseDetailPage() {
  const { caseId } = useParams();
  const { can } = useAuth();

  const [detail, setDetail] = useState(null);
  const [timeline, setTimeline] = useState(null);
  const [linkedTx, setLinkedTx] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  // Evaluation controls
  const [evaluating, setEvaluating] = useState(false);
  const [useLlmExtraction, setUseLlmExtraction] = useState(true);
  const [policyCodeOverride, setPolicyCodeOverride] = useState('');

  // Append message form
  const [newMessage, setNewMessage] = useState('');
  const [senderType, setSenderType] = useState('customer');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Record source check form
  const [sourceCheck, setSourceCheck] = useState({
    sourceType: 'exception_register',
    sourceSystem: 'exception-register-v1',
    status: 'available',
    coverageStart: '',
    coverageEnd: '',
    queryReference: '',
    errorCode: ''
  });
  const [savingCheck, setSavingCheck] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [caseDetail, caseTimeline] = await Promise.all([
        caseService.getDetail(caseId),
        caseService.getTimeline(caseId).catch(() => null)
      ]);
      setDetail(caseDetail);
      setTimeline(caseTimeline);

      if (caseDetail?.case?.external_reference) {
        const txRes = await transactionService
          .list({ externalTransactionRef: caseDetail.case.external_reference, pageSize: 1 })
          .catch(() => null);
        setLinkedTx(txRes?.data?.[0] || null);
      } else {
        setLinkedTx(null);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [caseId]);

  const handleEvaluate = async () => {
    setEvaluating(true);
    setError(null);
    setBanner(null);
    try {
      const res = await caseService.evaluate(caseId, {
        useLlmExtraction,
        ...(policyCodeOverride.trim() ? { policyCode: policyCodeOverride.trim() } : {})
      });
      setBanner({
        variant: 'success',
        title: `Evaluation #${res.sequence_number} completed: ${res.decision.toUpperCase()}`,
        message: `Reason: ${res.reason_code}`
      });
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setEvaluating(false);
    }
  };

  const handleAppendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    setSendingMsg(true);
    setError(null);
    try {
      await caseService.appendMessage(caseId, {
        senderType,
        body: newMessage.trim()
      });
      setNewMessage('');
      setBanner({ variant: 'success', message: 'Message appended to immutable case log.' });
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleRecordSourceCheck = async (e) => {
    e.preventDefault();
    setSavingCheck(true);
    setError(null);
    try {
      await exceptionService.recordSourceCheck({
        caseId,
        sourceType: sourceCheck.sourceType,
        sourceSystem: sourceCheck.sourceSystem.trim(),
        status: sourceCheck.status,
        ...(sourceCheck.coverageStart
          ? { coverageStart: new Date(sourceCheck.coverageStart).toISOString() }
          : {}),
        ...(sourceCheck.coverageEnd
          ? { coverageEnd: new Date(sourceCheck.coverageEnd).toISOString() }
          : {}),
        ...(sourceCheck.queryReference.trim()
          ? { queryReference: sourceCheck.queryReference.trim() }
          : {}),
        ...(sourceCheck.errorCode.trim() ? { errorCode: sourceCheck.errorCode.trim() } : {})
      });
      setBanner({ variant: 'success', message: 'Authoritative source check recorded.' });
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setSavingCheck(false);
    }
  };

  if (loading) {
    return <LoadingScreen label="Loading case evidence & decision history..." />;
  }

  if (!detail?.case) {
    return (
      <div className="space-y-4">
        <Link
          to="/app/cases"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Cases
        </Link>
        <Alert variant="error" message={error?.message || 'Case not found.'} />
      </div>
    );
  }

  const {
    case: c,
    messages = [],
    claims = [],
    evidenceItems = [],
    sourceChecks = [],
    currentDecision,
    decisionHistory = [],
    simulatedActions = [],
    reviews = []
  } = detail;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to="/app/cases"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Cases
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-xl font-semibold text-slate-900 dark:text-zinc-100">
              {c.case_number}
            </h1>
            <CaseStatusBadge status={c.status} />
            <DecisionBadge decision={currentDecision?.decision} />
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            {c.subject || c.case_type}
          </p>
        </div>

        {can('evaluate_case') && (
          <div
            data-tour="case-evaluate-box"
            className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-3.5 space-y-2.5 sm:min-w-[290px]"
          >
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={useLlmExtraction}
                  onChange={(e) => setUseLlmExtraction(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                AI Claim Extraction (Groq)
              </label>
              <HelpTip
                align="right"
                label="AI Extraction vs. Decision Rules"
                text="When checked, Groq/Gemini extracts structured claims and verbatim quotes from customer text (falling back to deterministic extraction if unavailable). Final decisions always come strictly from published Rule DSL rules."
              />
            </div>
            <input
              type="text"
              value={policyCodeOverride}
              onChange={(e) => setPolicyCodeOverride(e.target.value)}
              placeholder="Policy code override (optional)"
              className="w-full rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={handleEvaluate}
              disabled={evaluating}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
            >
              {evaluating ? (
                <LoadingSpinner size="sm" label="Evaluating..." />
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  {currentDecision ? 'Re-evaluate Case' : 'Run Deterministic Evaluation'}
                </>
              )}
            </button>
          </div>
        )}
      </div>

      <Alert variant="error" message={error?.message} details={error?.details} onDismiss={() => setError(null)} />
      <Alert
        variant={banner?.variant}
        title={banner?.title}
        message={banner?.message}
        onDismiss={() => setBanner(null)}
      />

      {/* Current Decision Outcome Panel */}
      {currentDecision ? (
        <div
          data-tour="case-decision-panel"
          className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Cpu className="h-4 w-4 text-indigo-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Automated Decision (Sequence #{currentDecision.sequence_number})
              </h2>
              <DecisionBadge decision={currentDecision.decision} />
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-zinc-400">
              <span>{currentDecision.reason_code}</span>
              <span>•</span>
              <span>
                Policy: {currentDecision.policy_code} v{currentDecision.policy_version_number}
              </span>
              <span>•</span>
              <span>Engine v{currentDecision.engine_version}</span>
            </div>
          </div>

          <p className="rounded-lg bg-slate-50 dark:bg-zinc-950/70 p-3.5 text-sm leading-relaxed text-slate-800 dark:text-zinc-200 border border-slate-200/70 dark:border-zinc-800">
            {currentDecision.explanation}
          </p>

          {Array.isArray(currentDecision.missing_fields) &&
            currentDecision.missing_fields.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-amber-700 dark:text-amber-300">
                  Missing Fields:
                </span>
                {currentDecision.missing_fields.map((f) => (
                  <span
                    key={f}
                    className="rounded bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 font-mono text-[11px] text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/20"
                  >
                    {f}
                  </span>
                ))}
              </div>
            )}

          {simulatedActions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-zinc-800 pt-3 text-xs text-slate-600 dark:text-zinc-400">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                <span>
                  Simulated Action:{' '}
                  <span className="font-mono font-medium text-slate-900 dark:text-zinc-100">
                    {simulatedActions[0].action_type}
                  </span>
                </span>
              </div>
              <span className="rounded bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 font-mono text-[11px]">
                external_side_effect: {String(simulatedActions[0].external_side_effect)}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div
          data-tour="case-decision-panel"
          className="rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 bg-white/60 dark:bg-zinc-900/40 p-5 text-xs text-slate-600 dark:text-zinc-400"
        >
          This case has not been evaluated yet. Record any required source availability checks below
          and click <strong>Run Deterministic Evaluation</strong>.
        </div>
      )}

      {/* Case Metadata + Linked Transaction + Human Reviews */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">Case Metadata</h3>
          <dl className="space-y-2">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Customer Ref</dt>
              <dd className="font-mono">{c.external_customer_ref || '-'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Customer Name</dt>
              <dd>{c.customer_display_name || '-'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Order Ref</dt>
              <dd className="font-mono">{c.external_reference || '-'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Channel</dt>
              <dd className="font-mono">{c.source_channel}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Received At</dt>
              <dd>{formatDateTime(c.received_at)}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Authoritative Transaction
          </h3>
          {linkedTx ? (
            <dl className="space-y-2">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Transaction Ref</dt>
                <dd className="font-mono">{linkedTx.external_transaction_ref}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Type / Status</dt>
                <dd className="font-mono">
                  {linkedTx.transaction_type} / {linkedTx.transaction_status}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Amount</dt>
                <dd className="font-mono font-medium">
                  {formatCurrencyMinor(linkedTx.amount_minor, linkedTx.currency)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Purchase Date</dt>
                <dd>{formatDateTime(linkedTx.occurred_at)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Source Record</dt>
                <dd className="font-mono">
                  {linkedTx.source_system}:{linkedTx.source_record_ref}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-slate-500 dark:text-zinc-400">
              No matching transaction matched by{' '}
              <span className="font-mono">{c.external_reference || 'order ref'}</span> yet. Import
              records on the Transactions page if required.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Human Reviews ({reviews.length})
            </h3>
            <Link to="/app/reviews" className="text-indigo-600 hover:underline dark:text-indigo-400">
              Review Queue
            </Link>
          </div>
          {reviews.length === 0 ? (
            <p className="text-slate-500 dark:text-zinc-400">
              No human escalation review triggered for this case.
            </p>
          ) : (
            <div className="space-y-2">
              {reviews.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-slate-200 dark:border-zinc-800 p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <VerificationBadge status={r.status} />
                    {r.resolution && (
                      <span className="font-mono font-medium">Resolution: {r.resolution}</span>
                    )}
                  </div>
                  {r.reviewer_notes && (
                    <p className="text-slate-600 dark:text-zinc-300">{r.reviewer_notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Messages & AI Extracted Claims */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Customer Messages */}
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Immutable Case Messages ({messages.length})
            </h3>
          </div>

          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                  <span className="font-mono font-semibold uppercase">{m.sender_type}</span>
                  <span>{formatDateTime(m.received_at)}</span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-zinc-200">
                  {m.body}
                </p>
                <p className="truncate font-mono text-[10px] text-slate-400">
                  SHA-256: {m.content_hash}
                </p>
              </div>
            ))}
          </div>

          {can('create_case') && (
            <form onSubmit={handleAppendMessage} className="border-t border-slate-200 dark:border-zinc-800 pt-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Append New Message
                </span>
                <select
                  value={senderType}
                  onChange={(e) => setSenderType(e.target.value)}
                  className="rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1 text-xs"
                >
                  <option value="customer">customer</option>
                  <option value="agent">agent</option>
                  <option value="system">system</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Append follow-up customer message or clarification..."
                className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={sendingMsg || !newMessage.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-800"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                {sendingMsg ? 'Appending...' : 'Append Message'}
              </button>
            </form>
          )}
        </div>

        {/* AI Extracted Claims */}
        <div
          data-tour="case-ai-claims"
          className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Extracted Customer Claims ({claims.length})
              </h3>
              <HelpTip
                label="Quote-Grounded Claims"
                text="Claims extracted from customer messages must match a verbatim quote and verify against authoritative records. Contradicted or unverified claims never override policy rules."
              />
            </div>
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              Untrusted until verified
            </span>
          </div>

          {claims.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              No claims extracted yet. Run an evaluation to extract and verify claims against
              authoritative registers.
            </p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {claims.map((cl) => (
                <div
                  key={cl.id}
                  className="rounded-lg border border-slate-200 dark:border-zinc-800 p-3.5 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                      {cl.claim_type} → {cl.predicate}
                    </span>
                    <VerificationBadge status={cl.trust_status} />
                  </div>
                  <blockquote className="border-l-2 border-slate-300 dark:border-zinc-700 pl-2.5 italic text-slate-600 dark:text-zinc-300">
                    &ldquo;{cl.quoted_text}&rdquo;
                  </blockquote>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Value: <code className="font-mono">{JSON.stringify(cl.claimed_value)}</code>
                    </span>
                    {cl.confidence !== null && (
                      <span className="font-mono">Extraction conf: {cl.confidence}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Authoritative Evidence & Source Checks */}
      <div data-tour="case-evidence-panel" className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-zinc-800 px-5 py-3.5">
            <ShieldAlert className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Provenance-Tracked Evidence Items ({evidenceItems.length})
            </h3>
          </div>
          {evidenceItems.length === 0 ? (
            <p className="p-5 text-xs text-slate-500 dark:text-zinc-400">
              Evidence items are generated and linked during evaluation.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Authority</th>
                    <th className="px-4 py-2.5">Fact Key</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Fact Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {evidenceItems.map((ev) => (
                    <tr key={ev.id}>
                      <td className="px-4 py-2.5 font-mono font-medium">{ev.evidence_code}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{ev.authority_level}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{ev.fact_key}</td>
                      <td className="px-4 py-2.5">
                        <VerificationBadge status={ev.verification_status} />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-zinc-400 max-w-xs truncate">
                        {JSON.stringify(ev.fact_value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Source Checks */}
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Source Availability Checks ({sourceChecks.length})
            </h3>
          </div>

          {sourceChecks.length > 0 && (
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {sourceChecks.map((sc) => (
                <div
                  key={sc.id}
                  className="rounded-lg border border-slate-200 dark:border-zinc-800 p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-medium">{sc.source_type}</span>
                    <VerificationBadge status={sc.status} />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {sc.source_system} • {formatDateTime(sc.queried_at)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {can('evaluate_case') && (
            <form onSubmit={handleRecordSourceCheck} className="border-t border-slate-200 dark:border-zinc-800 pt-3 space-y-2.5 text-xs">
              <p className="font-medium text-slate-700 dark:text-zinc-300">
                Record Source Check
              </p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={sourceCheck.sourceType}
                  onChange={(e) => setSourceCheck((p) => ({ ...p, sourceType: e.target.value }))}
                  className="rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1.5"
                >
                  <option value="exception_register">exception_register</option>
                  <option value="transaction">transaction</option>
                  <option value="policy">policy</option>
                  <option value="other">other</option>
                </select>
                <select
                  value={sourceCheck.status}
                  onChange={(e) => setSourceCheck((p) => ({ ...p, status: e.target.value }))}
                  className="rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1.5"
                >
                  <option value="available">available</option>
                  <option value="unavailable">unavailable</option>
                  <option value="partial">partial</option>
                  <option value="error">error</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={sourceCheck.sourceSystem}
                onChange={(e) => setSourceCheck((p) => ({ ...p, sourceSystem: e.target.value }))}
                placeholder="Source system (e.g. exception-register-v1)"
                className="w-full rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px]"
              />
              <input
                type="text"
                value={sourceCheck.queryReference}
                onChange={(e) => setSourceCheck((p) => ({ ...p, queryReference: e.target.value }))}
                placeholder="Query ref (e.g. E-101)"
                className="w-full rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px]"
              />
              <button
                type="submit"
                disabled={savingCheck}
                className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 px-3 py-1.5 font-medium hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-50"
              >
                {savingCheck ? 'Recording...' : 'Save Source Check'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Decision History & Audit Timeline */}
      <div data-tour="case-history-audit" className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Immutable Decision History ({decisionHistory.length})
            </h3>
          </div>
          {decisionHistory.length === 0 ? (
            <p className="text-xs text-slate-500">No historical evaluations yet.</p>
          ) : (
            <div className="space-y-2.5">
              {decisionHistory.map((d) => (
                <div
                  key={d.id}
                  className="rounded-lg border border-slate-200 dark:border-zinc-800 p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold">Seq #{d.sequence_number}</span>
                      <DecisionBadge decision={d.decision} />
                      {d.is_current && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" /> Current
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400">{formatDateTime(d.evaluated_at)}</span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-500">{d.reason_code}</p>
                  <p className="text-slate-600 dark:text-zinc-300">{d.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Audit Event Timeline ({timeline?.auditEvents?.length || 0})
            </h3>
          </div>
          {!timeline?.auditEvents?.length ? (
            <p className="text-xs text-slate-500">No audit events recorded.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {timeline.auditEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 border-l-2 border-slate-200 dark:border-zinc-700 pl-3 py-1 text-xs"
                >
                  <div>
                    <p className="font-mono font-medium text-slate-900 dark:text-zinc-100">
                      {ev.event_type}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {ev.entity_type} {ev.actor_name ? `• by ${ev.actor_name}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {formatDateTime(ev.occurred_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

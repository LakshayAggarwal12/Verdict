import { useEffect, useState } from 'react';
import { FlaskConical, Play, Plus, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { caseService } from '../../services/case.service.js';
import { evaluationService } from '../../services/evaluation.service.js';
import { REASON_CODES } from '../../utils/constants.js';
import { formatDateTime } from '../../utils/formatters.js';
import { Alert } from '../../components/common/Alert.jsx';
import { DecisionBadge, VerificationBadge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { HelpTip } from '../../components/common/HelpTip.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';

export function EvaluationsPage() {
  const { can } = useAuth();

  const [suites, setSuites] = useState([]);
  const [recentRuns, setRecentRuns] = useState([]);

  const [cases, setCases] = useState([]);
  const [suiteForm, setSuiteForm] = useState({ name: '', description: '' });
  const [selectedSuiteId, setSelectedSuiteId] = useState('');
  const [caseBinding, setCaseBinding] = useState({
    caseId: '',
    pairGroup: 'pair-1',
    expectedDecision: 'reject',
    expectedReasonCode: 'REFUND_WINDOW_EXPIRED_NO_VERIFIED_EXCEPTION',
    weight: 1
  });
  const [lookupRunId, setLookupRunId] = useState('');
  const [runData, setRunData] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const loadSuites = async ({ loadLatestRun = false } = {}) => {
    try {
      const data = await evaluationService.listSuites();
      const fetchedSuites = data.suites || [];
      const fetchedRuns = data.runs || [];
      setSuites(fetchedSuites);
      setRecentRuns(fetchedRuns);
      setSelectedSuiteId((prev) => prev || fetchedSuites[0]?.id || '');

      if (loadLatestRun && fetchedRuns[0]?.id) {
        setLookupRunId(fetchedRuns[0].id);
        const latest = await evaluationService.getRun(fetchedRuns[0].id);
        setRunData(latest);
      }
    } catch (err) {
      setError(err);
    }
  };

  useEffect(() => {
    loadSuites({ loadLatestRun: true });
    caseService
      .list({ page: 1, pageSize: 100 })
      .then((res) => {
        const rows = res.data || [];
        setCases(rows);
        if (rows[0]?.id) {
          setCaseBinding((p) => ({ ...p, caseId: rows[0].id }));
        }
      })
      .catch(() => { });
  }, []);

  const handleCreateSuite = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const suite = await evaluationService.createSuite({
        name: suiteForm.name.trim(),
        ...(suiteForm.description.trim() ? { description: suiteForm.description.trim() } : {})
      });
      setSelectedSuiteId(suite.id);
      setSuiteForm({ name: '', description: '' });
      await loadSuites();
      setBanner({ variant: 'success', message: `Evaluation suite created (${suite.id}).` });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleAddCase = async (e) => {
    e.preventDefault();
    if (!selectedSuiteId || !caseBinding.caseId) return;
    setError(null);
    setBusy(true);
    try {
      await evaluationService.addCases(selectedSuiteId, [
        {
          caseId: caseBinding.caseId,
          pairGroup: caseBinding.pairGroup.trim() || null,
          expectedDecision: caseBinding.expectedDecision,
          expectedReasonCode: caseBinding.expectedReasonCode || null,
          weight: Number(caseBinding.weight) || 1
        }
      ]);
      await loadSuites();
      setBanner({ variant: 'success', message: 'Case added to evaluation suite.' });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleRunSuite = async () => {
    if (!selectedSuiteId) return;
    setError(null);
    setBusy(true);
    try {
      const res = await evaluationService.runSuite(selectedSuiteId);
      setRunData(res);
      setLookupRunId(res.run.id);
      await loadSuites();
      setBanner({
        variant: 'success',
        message: `Suite run completed: ${res.run.summary?.overallRubricScore ?? 0}/100 rubric score.`
      });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleFetchRun = async (idToFetch = lookupRunId.trim()) => {
    if (!idToFetch) return;
    setError(null);
    setBusy(true);
    try {
      const res = await evaluationService.getRun(idToFetch);
      setRunData(res);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div data-tour="evaluations-header">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
          <span>Evaluation Suites & 100-Point Rubric</span>
          <HelpTip
            label="100-Point Paired Rubric"
            text="Measures Decision Accuracy (40), Misleading-Claim Resistance (20), Relevant Evidence (15), Uncertainty Handling (15), and Schema Reliability (10) across paired cases."
          />
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
          Run paired and adversarial cases to verify deterministic accuracy, misleading-claim resistance, and evidence grounding.
        </p>
      </div>

      <Alert variant="error" message={error?.message} details={error?.details} onDismiss={() => setError(null)} />
      <Alert variant={banner?.variant} message={banner?.message} onDismiss={() => setBanner(null)} />

      <div className="grid gap-6 lg:grid-cols-2">
        {can('create_evaluation_suite') && (
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              1. Create Suite & Bind Paired Cases
            </h2>

            <form onSubmit={handleCreateSuite} className="space-y-2.5 border-b border-slate-200 dark:border-zinc-800 pb-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={suiteForm.name}
                  onChange={(e) => setSuiteForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Suite name (e.g. Paired Refund Baseline)"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white dark:bg-indigo-500 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create
                </button>
              </div>
              <input
                type="text"
                value={suiteForm.description}
                onChange={(e) => setSuiteForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Description (optional)"
                className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
              />
            </form>

            <form onSubmit={handleAddCase} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-zinc-300">
                  Target Suite ID
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    required
                    value={selectedSuiteId}
                    onChange={(e) => setSelectedSuiteId(e.target.value)}
                    placeholder="Suite UUID"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 font-mono text-[11px]"
                  />
                  {suites.length > 0 && (
                    <select
                      value={selectedSuiteId}
                      onChange={(e) => setSelectedSuiteId(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1.5 text-xs max-w-[200px]"
                    >
                      <option value="">Select suite...</option>
                      {suites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.caseCount ?? 0} cases)
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-zinc-300">Case</label>
                  <select
                    required
                    value={caseBinding.caseId}
                    onChange={(e) => setCaseBinding((p) => ({ ...p, caseId: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Select case...</option>
                    {cases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.case_number} - {c.subject || c.case_type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-zinc-300">
                    Pair Group
                  </label>
                  <input
                    type="text"
                    value={caseBinding.pairGroup}
                    onChange={(e) => setCaseBinding((p) => ({ ...p, pairGroup: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-zinc-300">
                    Expected Decision
                  </label>
                  <select
                    value={caseBinding.expectedDecision}
                    onChange={(e) =>
                      setCaseBinding((p) => ({ ...p, expectedDecision: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="approve">approve</option>
                    <option value="reject">reject</option>
                    <option value="request_info">request_info</option>
                    <option value="escalate">escalate</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-zinc-300">
                    Expected Reason Code
                  </label>
                  <select
                    value={caseBinding.expectedReasonCode}
                    onChange={(e) =>
                      setCaseBinding((p) => ({ ...p, expectedReasonCode: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px]"
                  >
                    <option value="">Any</option>
                    {REASON_CODES.map((rc) => (
                      <option key={rc} value={rc}>
                        {rc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={busy || !selectedSuiteId || !caseBinding.caseId}
                  className="rounded-lg border border-slate-300 dark:border-zinc-700 px-3.5 py-2 font-medium hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-50"
                >
                  Add Case to Suite
                </button>
                {can('run_evaluation') && (
                  <button
                    type="button"
                    disabled={busy || !selectedSuiteId}
                    onClick={handleRunSuite}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 font-medium text-white dark:bg-indigo-500 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Run Suite Evaluation
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {/* Run Lookup */}
        <div data-tour="evaluations-runs" className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            2. Inspect Evaluation Run Results
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={lookupRunId}
              onChange={(e) => setLookupRunId(e.target.value)}
              placeholder="Paste Run UUID..."
              className="flex-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => handleFetchRun()}
              disabled={busy || !lookupRunId.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-zinc-800 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              Load Run
            </button>
          </div>

          {recentRuns.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500">Recent Suite Runs (organization):</p>
              <div className="flex flex-wrap gap-1.5">
                {recentRuns.slice(0, 6).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setLookupRunId(r.id);
                      handleFetchRun(r.id);
                    }}
                    className="rounded border border-slate-200 dark:border-zinc-800 px-2 py-1 font-mono text-[10px] hover:bg-slate-50 dark:hover:bg-zinc-800"
                  >
                    {r.suite_name ? `${r.suite_name.slice(0, 14)} · ` : ''}
                    {r.id.slice(0, 8)}…
                  </button>
                ))}
              </div>
            </div>
          )}

          {busy && <LoadingSpinner size="sm" label="Running evaluation..." />}

          {!runData ? (
            <EmptyState
              icon={FlaskConical}
              title="No evaluation run loaded"
              description="Create a suite, attach paired cases, and click Run Suite Evaluation-or enter an existing Run UUID."
            />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-slate-50 dark:bg-zinc-950 p-3">
                  <p className="text-[11px] text-slate-500">Rubric Score</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-indigo-600 dark:text-indigo-400">
                    {runData.run?.summary?.overallRubricScore ?? 0}/100
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-zinc-950 p-3">
                  <p className="text-[11px] text-slate-500">Accuracy</p>
                  <p className="mt-1 font-mono text-lg font-semibold">
                    {Math.round((runData.run?.summary?.accuracy ?? 0) * 100)}%
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-zinc-950 p-3">
                  <p className="text-[11px] text-slate-500">Paired Groups</p>
                  <p className="mt-1 font-mono text-lg font-semibold">
                    {runData.run?.summary?.pairedGroupsPassed ?? 0}/
                    {runData.run?.summary?.pairedGroupsTotal ?? 0}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Engine v{runData.run?.engine_version} • {formatDateTime(runData.run?.completed_at)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Results Table */}
      {runData?.results?.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60">
          <div className="border-b border-slate-200 dark:border-zinc-800 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Case-by-Case Evaluation Breakdown ({runData.results.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Case</th>
                  <th className="px-4 py-3">Pair Group</th>
                  <th className="px-4 py-3">Expected</th>
                  <th className="px-4 py-3">Actual</th>
                  <th className="px-4 py-3">Pass</th>
                  <th className="px-4 py-3">Total Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {runData.results.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{r.case_number}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {r.pair_group || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <DecisionBadge decision={r.expected_decision} />
                    </td>
                    <td className="px-4 py-3">
                      <DecisionBadge decision={r.actual_decision} />
                    </td>
                    <td className="px-4 py-3">
                      <VerificationBadge status={r.decision_correct ? 'verified' : 'contradicted'} />
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold">{r.total_score}/100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

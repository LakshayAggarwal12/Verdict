import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { policyService } from '../../services/policy.service.js';
import { ALLOWED_RULE_FACTS, ALLOWED_RULE_OPERATORS } from '../../utils/constants.js';
import { formatDateTime } from '../../utils/formatters.js';
import { Alert } from '../../components/common/Alert.jsx';
import { VerificationBadge } from '../../components/common/Badge.jsx';
import { LoadingScreen } from '../../components/common/LoadingSpinner.jsx';
import { CreateVersionModal } from '../../components/policies/CreateVersionModal.jsx';

export function PolicyDetailPage() {
  const { policyId } = useParams();
  const { can } = useAuth();

  const [detail, setDetail] = useState(null);
  const [selectedVersionId, setSelectedVersionId] = useState(null);
  const [rulesData, setRulesData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);
  const [showNewVersion, setShowNewVersion] = useState(false);

  const loadPolicy = async (preferVersionId = null) => {
    setLoading(true);
    setError(null);
    try {
      const data = await policyService.getDetail(policyId);
      setDetail(data);
      const versions = data.versions || [];
      const targetId = preferVersionId || versions[0]?.id || null;
      setSelectedVersionId(targetId);
      if (targetId) {
        const r = await policyService.listRules(policyId, targetId);
        setRulesData(r);
      } else {
        setRulesData(null);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolicy();
  }, [policyId]);

  const handleSelectVersion = async (versionId) => {
    setSelectedVersionId(versionId);
    try {
      const r = await policyService.listRules(policyId, versionId);
      setRulesData(r);
    } catch (err) {
      setError(err);
    }
  };

  const handlePublish = async (versionId) => {
    setPublishing(true);
    setError(null);
    setBanner(null);
    try {
      await policyService.publishVersion(policyId, versionId);
      setBanner({
        variant: 'success',
        message: 'Policy version published and locked as immutable.'
      });
      await loadPolicy(versionId);
    } catch (err) {
      setError(err);
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return <LoadingScreen label="Loading policy versions and rules..." />;
  }

  if (!detail?.policy) {
    return (
      <div className="space-y-4">
        <Link to="/app/policies" className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Policies
        </Link>
        <Alert variant="error" message={error?.message || 'Policy not found.'} />
      </div>
    );
  }

  const { policy, versions = [] } = detail;
  const selectedVersion = versions.find((v) => v.id === selectedVersionId) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to="/app/policies"
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:text-zinc-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Policies
          </Link>
          <div className="mt-2 flex items-center gap-2.5">
            <h1 className="font-mono text-xl font-semibold text-slate-900 dark:text-zinc-100">
              {policy.policy_code}
            </h1>
            <VerificationBadge status={policy.status} />
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">{policy.title}</p>
        </div>

        {can('create_policy_draft') && (
          <button
            type="button"
            onClick={() => setShowNewVersion(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <Plus className="h-3.5 w-3.5" />
            New Draft Version
          </button>
        )}
      </div>

      <Alert variant="error" message={error?.message} details={error?.details} onDismiss={() => setError(null)} />
      <Alert variant={banner?.variant} message={banner?.message} onDismiss={() => setBanner(null)} />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Version List */}
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Policy Versions ({versions.length})
          </h2>

          {versions.length === 0 ? (
            <p className="text-xs text-slate-500">
              No versions yet. Create a draft version to define deterministic rules.
            </p>
          ) : (
            <div className="space-y-2">
              {versions.map((v) => {
                const isSelected = v.id === selectedVersionId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleSelectVersion(v.id)}
                    className={`w-full rounded-lg border p-3 text-left text-xs transition-colors ${isSelected
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800/40'
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold flex items-center gap-1.5">
                        v{v.version_number}
                        {v.status === 'published' && <Lock className="h-3 w-3 text-emerald-500" />}
                      </span>
                      <VerificationBadge status={v.status} />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                      Effective: {formatDateTime(v.effective_from)}
                    </p>
                    {v.effective_to && (
                      <p className="text-[11px] text-slate-500">
                        Until: {formatDateTime(v.effective_to)}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* DSL Allow-list Reference */}
          <div className="border-t border-slate-200 dark:border-zinc-800 pt-3 text-[11px] text-slate-500 dark:text-zinc-400 space-y-2">
            <p className="font-medium text-slate-700 dark:text-zinc-300">
              DSL Security Constraints
            </p>
            <p>
              Published versions are immutable in PostgreSQL. Only allow-listed facts and operators
              are evaluated-no arbitrary code execution.
            </p>
            <details>
              <summary className="cursor-pointer font-medium text-indigo-600 dark:text-indigo-400">
                View allowed facts & operators
              </summary>
              <div className="mt-2 space-y-1.5 font-mono text-[10px]">
                <p className="font-semibold">Facts:</p>
                <p className="break-words">{ALLOWED_RULE_FACTS.join(', ')}</p>
                <p className="font-semibold pt-1">Operators:</p>
                <p className="break-words">{ALLOWED_RULE_OPERATORS.join(', ')}</p>
              </div>
            </details>
          </div>
        </div>

        {/* Version Detail & Rules */}
        <div className="lg:col-span-2 space-y-5">
          {selectedVersion ? (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                        Version {selectedVersion.version_number}
                      </h2>
                      <VerificationBadge status={selectedVersion.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                      Timezone: <span className="font-mono">{selectedVersion.metadata?.timezone || 'UTC'}</span> •
                      Window: <span className="font-mono">{selectedVersion.metadata?.standardWindowDays ?? 14}d</span>
                    </p>
                  </div>

                  {selectedVersion.status === 'draft' && can('publish_policy') && (
                    <button
                      type="button"
                      disabled={publishing}
                      onClick={() => handlePublish(selectedVersion.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {publishing ? 'Publishing...' : 'Publish Version'}
                    </button>
                  )}

                  {selectedVersion.status === 'published' && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 px-3 py-1.5 text-xs text-slate-600 dark:text-zinc-300">
                      <Lock className="h-3.5 w-3.5" />
                      Immutable Snapshot
                    </span>
                  )}
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-zinc-950/70 p-3.5 text-xs text-slate-700 dark:text-zinc-300 border border-slate-200/70 dark:border-zinc-800">
                  {selectedVersion.source_text}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Deterministic Rules ({rulesData?.rules?.length || 0})
                </h3>
                <div className="space-y-3">
                  {(rulesData?.rules || []).map((rule) => (
                    <div
                      key={rule.id}
                      className="rounded-lg border border-slate-200 dark:border-zinc-800 p-4 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                            {rule.rule_code}
                          </span>
                          <span className="rounded bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px]">
                            priority {rule.priority}
                          </span>
                          <span className="rounded bg-indigo-50 dark:bg-indigo-950/50 px-1.5 py-0.5 font-mono text-[10px] text-indigo-700 dark:text-indigo-300">
                            {rule.rule_type}
                          </span>
                        </div>
                        <span className="font-mono font-semibold text-slate-700 dark:text-zinc-200">
                          → {rule.effect?.decision} ({rule.effect?.reasonCode})
                        </span>
                      </div>
                      <p className="font-medium text-slate-800 dark:text-zinc-200">{rule.title}</p>
                      <p className="text-slate-500 dark:text-zinc-400">{rule.description}</p>
                      <pre className="overflow-x-auto rounded bg-slate-50 dark:bg-zinc-950 p-2.5 font-mono text-[11px] text-slate-700 dark:text-zinc-300">
                        {JSON.stringify(rule.condition, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 p-8 text-center text-xs text-slate-500">
              Select or create a policy version to inspect its rules.
            </div>
          )}
        </div>
      </div>

      <CreateVersionModal
        open={showNewVersion}
        onClose={() => setShowNewVersion(false)}
        policyId={policyId}
        onCreated={(created) => loadPolicy(created?.version?.id)}
      />
    </div>
  );
}

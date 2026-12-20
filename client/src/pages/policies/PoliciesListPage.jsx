import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileCheck2, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { policyService } from '../../services/policy.service.js';
import { formatDateTime } from '../../utils/formatters.js';
import { Alert } from '../../components/common/Alert.jsx';
import { VerificationBadge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { HelpTip } from '../../components/common/HelpTip.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';

export function PoliciesListPage() {
  const { can } = useAuth();
  const navigate = useNavigate();

  const [policies, setPolicies] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState(null);
  const [form, setForm] = useState({
    policyCode: 'REFUND_POLICY',
    title: 'Standard Refund Policy',
    description: ''
  });

  const loadPolicies = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await policyService.list({
        status: statusFilter || undefined,
        page,
        pageSize: 20
      });
      setPolicies(res.data || []);
      setPagination(res.pagination || { page: 1, pageSize: 20, total: 0 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolicies();
  }, [statusFilter, page]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError(null);
    setCreating(true);
    try {
      const created = await policyService.create({
        policyCode: form.policyCode.trim(),
        title: form.title.trim(),
        ...(form.description.trim() ? { description: form.description.trim() } : {})
      });
      setShowCreate(false);
      navigate(`/app/policies/${created.id}`);
    } catch (err) {
      setFormError(err);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div data-tour="policies-header" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            <span>Policy Management</span>
            <HelpTip
              label="Immutable Policy Versioning"
              text="Policies contain versioned Rule DSL definitions. Once a draft version is published, PostgreSQL blocks edits to preserve auditability-create a new version to update rules."
            />
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
            Versioned, immutable policy rules evaluated deterministically by the decision engine.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          {can('create_policy_draft') && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Policy
            </button>
          )}
        </div>
      </div>

      <Alert variant="error" message={error?.message} onDismiss={() => setError(null)} />

      <div data-tour="policies-table" className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60">
        {loading ? (
          <div className="flex justify-center py-14">
            <LoadingSpinner label="Loading policies..." />
          </div>
        ) : policies.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileCheck2}
              title="No policies configured yet"
              description="Step 1: Create a policy document, add a Rule DSL version, and publish it so VERDICT can evaluate refund cases. See Product Guide Section 03 for sample rules."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {can('create_policy_draft') && (
                    <button
                      type="button"
                      onClick={() => setShowCreate(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-indigo-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Policy
                    </button>
                  )}
                  <Link
                    to="/app/guide"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    View Policy Guide
                  </Link>
                </div>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Policy Code</th>
                  <th className="px-4 py-3">Title & Description</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {policies.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link
                        to={`/app/policies/${p.id}`}
                        className="font-mono font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {p.policy_code}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-zinc-100">{p.title}</p>
                      {p.description && (
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                          {p.description}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <VerificationBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500 dark:text-zinc-400">
                      {formatDateTime(p.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination pagination={pagination} onPageChange={setPage} />
      </div>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Policy Document"
        description="Creates a policy container. Next, add a version with structured rules and publish it."
        maxWidth="max-w-lg"
      >
        <Alert
          variant="error"
          message={formError?.message}
          details={formError?.details}
          onDismiss={() => setFormError(null)}
          className="mb-4"
        />
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Policy Code <span className="text-slate-400">(letters, numbers, _, -)</span>
            </label>
            <input
              type="text"
              required
              pattern="^[A-Za-z0-9_-]+$"
              value={form.policyCode}
              onChange={(e) => setForm((p) => ({ ...p, policyCode: e.target.value.toUpperCase() }))}
              placeholder="REFUND_POLICY"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Title
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Description
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Standard 14-day refund eligibility and verified exception register rules."
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white dark:bg-indigo-500 disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create Policy'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

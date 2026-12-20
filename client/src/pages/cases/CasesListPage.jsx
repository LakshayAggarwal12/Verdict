import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Scale, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { caseService } from '../../services/case.service.js';
import { formatDateTime } from '../../utils/formatters.js';
import { Alert } from '../../components/common/Alert.jsx';
import { CaseStatusBadge, DecisionBadge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { HelpTip } from '../../components/common/HelpTip.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';
import { CreateCaseModal } from '../../components/cases/CreateCaseModal.jsx';

export function CasesListPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [cases, setCases] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    decision: '',
    page: 1
  });
  const [showCreate, setShowCreate] = useState(searchParams.get('new') === '1');

  const fetchCases = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await caseService.list({
        search: filters.search.trim() || undefined,
        status: filters.status || undefined,
        page: filters.page,
        pageSize: 20,
        sortBy: 'received_at',
        sortOrder: 'desc'
      });
      setCases(res.data || []);
      setPagination(res.pagination || { page: 1, pageSize: 20, total: 0 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases();
  }, [filters.status, filters.page]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setShowCreate(true);
    }
  }, [searchParams]);

  // Note: backend GET /cases filters by status, caseType, sourceChannel, search.
  // Decision filter applies to current page rows cleanly without fabricating API parameters.
  const displayedCases = useMemo(() => {
    if (!filters.decision) return cases;
    if (filters.decision === 'unevaluated') {
      return cases.filter((c) => !c.current_decision);
    }
    return cases.filter((c) => c.current_decision === filters.decision);
  }, [cases, filters.decision]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setFilters((p) => ({ ...p, page: 1 }));
    fetchCases();
  };

  const closeCreateModal = () => {
    setShowCreate(false);
    if (searchParams.has('new')) {
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  };

  return (
    <div className="space-y-5">
      <div data-tour="cases-header" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            <span>Refund Cases</span>
            <HelpTip
              label="Case Evaluation Workflow"
              text="Create or open a case to inspect customer claims, authoritative order records, and source checks, then run deterministic evaluation. Outcomes are simulated with zero live payment side effects."
            />
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
            Inspect customer requests, extract AI claims, and run deterministic policy evaluations.
          </p>
        </div>

        {can('create_case') && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            New Case
          </button>
        )}
      </div>

      {/* Filters */}
      <form
        data-tour="cases-filters"
        onSubmit={handleSearchSubmit}
        className="grid gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 sm:grid-cols-4"
      >
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
            placeholder="Search case number, subject, or order ref..."
            className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <select
          value={filters.status}
          onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, page: 1 }))}
          className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
        >
          <option value="">All Statuses</option>
          <option value="received">Received</option>
          <option value="processing">Processing</option>
          <option value="decided">Decided</option>
          <option value="under_review">Under Review</option>
          <option value="closed">Closed</option>
          <option value="failed">Failed</option>
        </select>

        <div className="flex gap-2">
          <select
            value={filters.decision}
            onChange={(e) => setFilters((p) => ({ ...p, decision: e.target.value }))}
            className="flex-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
          >
            <option value="">All Decisions</option>
            <option value="approve">Approve</option>
            <option value="reject">Reject</option>
            <option value="request_info">Request Info</option>
            <option value="escalate">Escalate</option>
            <option value="unevaluated">Unevaluated</option>
          </select>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-zinc-800 dark:hover:bg-zinc-700"
          >
            Search
          </button>
        </div>
      </form>

      <Alert variant="error" message={error?.message} onDismiss={() => setError(null)} />

      {/* Table */}
      <div data-tour="cases-table" className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60">
        {loading ? (
          <div className="flex justify-center py-14">
            <LoadingSpinner label="Loading refund cases..." />
          </div>
        ) : displayedCases.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Scale}
              title="No matching cases"
              description="Make sure a published policy and matching customer transaction exist, then create your first refund case to test deterministic evaluation."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {can('create_case') && (
                    <button
                      type="button"
                      onClick={() => setShowCreate(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-indigo-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Case
                    </button>
                  )}
                  <Link
                    to="/app/policies"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    Check Policies
                  </Link>
                  <Link
                    to="/app/transactions"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    Check Transactions
                  </Link>
                </div>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/60 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Case</th>
                  <th className="px-4 py-3">Subject / Reference</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Decision</th>
                  <th className="px-4 py-3">Reason Code</th>
                  <th className="px-4 py-3">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {displayedCases.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link
                        to={`/app/cases/${c.id}`}
                        className="font-mono font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {c.case_number}
                      </Link>
                      <div className="text-[11px] text-slate-400">{c.case_type}</div>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="truncate font-medium text-slate-900 dark:text-zinc-100">
                        {c.subject || '-'}
                      </p>
                      {c.external_reference && (
                        <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                          Ref: {c.external_reference}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-zinc-300">
                      <div>{c.customer_display_name || '-'}</div>
                      {c.external_customer_ref && (
                        <div className="font-mono text-[11px] text-slate-400">
                          {c.external_customer_ref}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <CaseStatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <DecisionBadge decision={c.current_decision} />
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600 dark:text-zinc-400">
                      {c.current_reason_code || '-'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500 dark:text-zinc-400">
                      {formatDateTime(c.received_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          pagination={pagination}
          onPageChange={(page) => setFilters((p) => ({ ...p, page }))}
        />
      </div>

      <CreateCaseModal
        open={showCreate}
        onClose={closeCreateModal}
        onCreated={(created) => {
          if (created?.case?.id) {
            navigate(`/app/cases/${created.case.id}`);
          } else {
            fetchCases();
          }
        }}
      />
    </div>
  );
}

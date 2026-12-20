import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  XCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { analyticsService } from '../../services/analytics.service.js';
import { caseService } from '../../services/case.service.js';
import { policyService } from '../../services/policy.service.js';
import { reviewService } from '../../services/review.service.js';
import { transactionService } from '../../services/transaction.service.js';
import { DECISION_META } from '../../utils/constants.js';
import { formatCurrencyMinor, formatRelativeDate } from '../../utils/formatters.js';
import { Alert } from '../../components/common/Alert.jsx';
import { CaseStatusBadge, DecisionBadge, VerificationBadge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { HelpTip } from '../../components/common/HelpTip.jsx';
import { LoadingScreen } from '../../components/common/LoadingSpinner.jsx';

export function DashboardPage() {
  const { session, can } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState({
    metrics: null,
    casesRes: { data: [], pagination: { total: 0 } },
    policiesRes: { data: [], pagination: { total: 0 } },
    reviewsRes: { data: [], pagination: { total: 0 } },
    transactionsRes: { data: [], pagination: { total: 0 } }
  });

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [metrics, casesRes, policiesRes, reviewsRes, transactionsRes] = await Promise.all([
        can('view_metrics') ? analyticsService.getMetrics().catch(() => null) : Promise.resolve(null),
        caseService.list({ page: 1, pageSize: 100 }),
        policyService.list({ page: 1, pageSize: 50 }),
        reviewService.list({ page: 1, pageSize: 50 }),
        transactionService.list({ page: 1, pageSize: 100 })
      ]);
      setData({ metrics, casesRes, policiesRes, reviewsRes, transactionsRes });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const computed = useMemo(() => {
    const cases = data.casesRes?.data || [];
    const policies = data.policiesRes?.data || [];
    const reviews = data.reviewsRes?.data || [];
    const transactions = data.transactionsRes?.data || [];
    const metrics = data.metrics;

    // Decision counts from /metrics if available, else derived from cases
    const decisionMap = { approve: 0, reject: 0, request_info: 0, escalate: 0 };
    if (metrics?.decisionCounts) {
      for (const row of metrics.decisionCounts) {
        decisionMap[row.decision] = row.count;
      }
    } else {
      for (const c of cases) {
        if (c.current_decision && decisionMap[c.current_decision] !== undefined) {
          decisionMap[c.current_decision] += 1;
        }
      }
    }

    const decisionChartData = Object.entries(decisionMap)
      .filter(([, count]) => count > 0)
      .map(([decision, count]) => ({
        name: DECISION_META[decision]?.label || decision,
        value: count,
        color: DECISION_META[decision]?.chartColor || '#64748b'
      }));

    const reasonChartData = (metrics?.reasonCodeCounts || []).slice(0, 6).map((r) => ({
      reason: r.reason_code,
      count: r.count
    }));

    const pendingReviews = reviews.filter(
      (r) => r.status === 'open' || r.status === 'in_progress'
    ).length;

    const activePolicies = policies.filter((p) => p.status === 'active').length;

    // Sum purchase/refund amounts grouped by currency
    const totalsByCurrency = {};
    for (const tx of transactions) {
      if (tx.amount_minor !== null && tx.amount_minor !== undefined) {
        const cur = tx.currency || 'USD';
        totalsByCurrency[cur] = (totalsByCurrency[cur] || 0) + Number(tx.amount_minor);
      }
    }
    const primaryCurrency = Object.keys(totalsByCurrency)[0] || 'USD';
    const primaryTotalMinor = totalsByCurrency[primaryCurrency] || 0;

    return {
      totalCases: data.casesRes?.pagination?.total ?? cases.length,
      approvedCount: decisionMap.approve,
      rejectedCount: decisionMap.reject,
      pendingReviews,
      totalPolicies: data.policiesRes?.pagination?.total ?? policies.length,
      activePolicies,
      totalTransactions: data.transactionsRes?.pagination?.total ?? transactions.length,
      primaryCurrency,
      primaryTotalMinor,
      decisionChartData,
      reasonChartData,
      recentCases: cases.slice(0, 6),
      policies: policies.slice(0, 5),
      extractionFailures: metrics?.extractionFailuresCount ?? 0,
      sourceFailures: metrics?.sourceAvailabilityFailures || []
    };
  }, [data]);

  if (loading) {
    return <LoadingScreen label="Loading organization metrics..." />;
  }

  return (
    <div className="space-y-6">
      <div data-tour="dashboard-header" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            <span>Operations Overview</span>
            <HelpTip
              label="Operations Overview"
              text="Shows live tenant counts, simulated decision outcomes, and quick entry points into policies, cases, and reviews. For deeper hands-on testing steps, open Product Guide in the sidebar."
            />
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
            Live metrics and refund decision telemetry for{' '}
            <span className="font-medium text-slate-700 dark:text-zinc-200">
              {session?.organizationName}
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          {can('create_case') && (
            <Link
              to="/app/cases?new=1"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              New Refund Case
            </Link>
          )}
        </div>
      </div>

      <Alert variant="error" message={error?.message} onDismiss={() => setError(null)} />

      {/* KPI Cards */}
      <div data-tour="dashboard-kpis" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Total Refund Cases</span>
            <Scale className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            {computed.totalCases}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
            Tracked in tenant ledger
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Approved</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400">
            {computed.approvedCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
            Verified policy/exception match
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Rejected</span>
            <XCircle className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-rose-600 dark:text-rose-400">
            {computed.rejectedCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
            Confirmed out-of-policy
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Pending Reviews</span>
            <ClipboardCheck className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            {computed.pendingReviews}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
            Escalated for human audit
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
            <span>Tracked Transaction Volume</span>
            <Receipt className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            {computed.totalTransactions > 0
              ? formatCurrencyMinor(computed.primaryTotalMinor, computed.primaryCurrency)
              : '-'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
            Across {computed.totalTransactions} record(s)
          </p>
        </div>
      </div>

      {/* Onboarding CTA if fresh org */}
      {computed.totalCases === 0 && computed.totalPolicies === 0 && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Get started with your new VERDICT workspace
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
            Follow these steps to run your first deterministic refund evaluation:
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Link
              to="/app/policies"
              className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-xs font-medium hover:border-indigo-400 transition-colors"
            >
              <span>1. Create & publish a refund policy</span>
              <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
            </Link>
            <Link
              to="/app/transactions"
              className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-xs font-medium hover:border-indigo-400 transition-colors"
            >
              <span>2. Import transaction records</span>
              <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
            </Link>
            <Link
              to="/app/cases?new=1"
              className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-xs font-medium hover:border-indigo-400 transition-colors"
            >
              <span>3. Create & evaluate a case</span>
              <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
            </Link>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                Decision Distribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Current automated outcomes across evaluated cases
              </p>
            </div>
          </div>

          {computed.decisionChartData.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={Scale}
                title="No evaluated decisions yet"
                description="Create and evaluate a refund case to see decision distribution."
              />
            </div>
          ) : (
            <div className="mt-4 grid items-center gap-4 sm:grid-cols-2">
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={computed.decisionChartData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={3}
                    >
                      {computed.decisionChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {computed.decisionChartData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-slate-700 dark:text-zinc-300">{item.name}</span>
                    </div>
                    <span className="font-mono font-medium text-slate-900 dark:text-zinc-100">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Top Decision Reason Codes
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Deterministic rules and evidence triggers across evaluated cases
            </p>
          </div>

          {computed.reasonChartData.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={FileCheck2}
                title="No reason-code metrics yet"
                description={
                  can('view_metrics')
                    ? 'Reason-code frequencies appear here once cases are evaluated.'
                    : 'Your role does not have access to /api/v1/metrics telemetry.'
                }
              />
            </div>
          ) : (
            <div className="mt-4 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={computed.reasonChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                >
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="reason"
                    width={175}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v) => (v.length > 26 ? `${v.slice(0, 24)}…` : v)}
                  />
                  <Tooltip />
                  <Bar dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Cases & Policy Statistics */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Recent Cases
            </h2>
            <Link
              to="/app/cases"
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              View all
            </Link>
          </div>
          {computed.recentCases.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Scale}
                title="No cases in organization"
                description="Create a refund case to start extracting claims and running deterministic evaluations."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800">
              {computed.recentCases.map((c) => (
                <Link
                  key={c.id}
                  to={`/app/cases/${c.id}`}
                  className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50 dark:hover:bg-zinc-800/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-zinc-100">
                        {c.case_number}
                      </span>
                      <CaseStatusBadge status={c.status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-zinc-400">
                      {c.subject || c.case_type}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <DecisionBadge decision={c.current_decision} />
                    <span className="hidden text-[11px] text-slate-400 sm:inline">
                      {formatRelativeDate(c.received_at)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Policy Summary
            </h2>
            <Link
              to="/app/policies"
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Manage
            </Link>
          </div>
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-zinc-800/60 px-3.5 py-2.5 text-xs">
              <span className="text-slate-600 dark:text-zinc-400">Active Published Policies</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                {computed.activePolicies} / {computed.totalPolicies}
              </span>
            </div>

            {computed.policies.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                No policies defined yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {computed.policies.map((p) => (
                  <Link
                    key={p.id}
                    to={`/app/policies/${p.id}`}
                    className="flex items-center justify-between rounded-lg border border-slate-100 dark:border-zinc-800 px-3 py-2 hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-medium text-slate-900 dark:text-zinc-100">
                        {p.policy_code}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                        {p.title}
                      </p>
                    </div>
                    <VerificationBadge status={p.status} />
                  </Link>
                ))}
              </div>
            )}

            <div className="border-t border-slate-200 dark:border-zinc-800 pt-3 text-[11px] text-slate-500 dark:text-zinc-400 space-y-1">
              <div className="flex justify-between">
                <span>AI Extraction Fallbacks</span>
                <span className="font-mono">{computed.extractionFailures}</span>
              </div>
              <div className="flex justify-between">
                <span>Source Availability Alerts</span>
                <span className="font-mono">
                  {computed.sourceFailures.reduce((acc, s) => acc + s.count, 0)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

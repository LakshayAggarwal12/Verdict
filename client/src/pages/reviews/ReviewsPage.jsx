import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, MessageSquare, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { reviewService } from '../../services/review.service.js';
import { formatDateTime } from '../../utils/formatters.js';
import { Alert } from '../../components/common/Alert.jsx';
import { DecisionBadge, VerificationBadge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { HelpTip } from '../../components/common/HelpTip.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';

export function ReviewsPage() {
  const { session, can } = useAuth();
  const [reviews, setReviews] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [activeReview, setActiveReview] = useState(null);
  const [resolutionForm, setResolutionForm] = useState({
    resolution: 'approve',
    reviewerNotes: '',
    dismiss: false
  });
  const [noteText, setNoteText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reviewService.list({
        status: statusFilter || undefined,
        page,
        pageSize: 20
      });
      setReviews(res.data || []);
      setPagination(res.pagination || { page: 1, pageSize: 20, total: 0 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, [statusFilter, page]);

  const handleAssignToSelf = async (reviewId) => {
    setError(null);
    try {
      await reviewService.assign(reviewId, session.userId);
      setBanner({ variant: 'success', message: 'Review assigned to you.' });
      await loadReviews();
    } catch (err) {
      setError(err);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim() || !activeReview) return;
    setSubmitting(true);
    setError(null);
    try {
      await reviewService.addNote(activeReview.id, noteText.trim());
      setNoteText('');
      setBanner({ variant: 'success', message: 'Reviewer note appended.' });
      await loadReviews();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (e) => {
    e.preventDefault();
    if (!activeReview) return;
    setSubmitting(true);
    setError(null);
    try {
      await reviewService.resolve(activeReview.id, {
        resolution: resolutionForm.resolution,
        reviewerNotes: resolutionForm.reviewerNotes.trim() || undefined,
        dismiss: resolutionForm.dismiss
      });
      setActiveReview(null);
      setBanner({
        variant: 'success',
        message: 'Human review resolved. Automated decision record remains preserved.'
      });
      await loadReviews();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div data-tour="reviews-header" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            <span>Human Review Queue</span>
            <HelpTip
              label="Escalation Oversight"
              text="Cases returning ESCALATE automatically open a review here. Reviewers can assign, add notes, and resolve without overwriting the original automated decision record."
            />
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
            Escalated cases requiring human adjudication. Resolutions are stored separately from automated decisions.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs"
        >
          <option value="">All Statuses</option>
          <option value="open">open</option>
          <option value="in_progress">in_progress</option>
          <option value="resolved">resolved</option>
          <option value="dismissed">dismissed</option>
        </select>
      </div>

      <Alert variant="error" message={error?.message} details={error?.details} onDismiss={() => setError(null)} />
      <Alert variant={banner?.variant} message={banner?.message} onDismiss={() => setBanner(null)} />

      <div data-tour="reviews-table" className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60">
        {loading ? (
          <div className="flex justify-center py-14">
            <LoadingSpinner label="Loading review queue..." />
          </div>
        ) : reviews.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ClipboardCheck}
              title="Review queue is empty"
              description="Cases that escalate due to conflicting records or policy ambiguity appear here automatically."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Case</th>
                  <th className="px-4 py-3">Automated Outcome</th>
                  <th className="px-4 py-3">Review Status</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Resolution</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {reviews.map((r) => {
                  const isOpen = r.status === 'open' || r.status === 'in_progress';
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-3">
                        <Link
                          to={`/app/cases/${r.case_id}`}
                          className="font-mono font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {r.case_number}
                        </Link>
                        <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {r.subject || '-'}
                        </p>
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <DecisionBadge decision={r.automated_decision} />
                        <p className="font-mono text-[10px] text-slate-500">
                          {r.automated_reason_code}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <VerificationBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-zinc-300">
                        {r.assigned_to_name || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        {r.resolution || '-'}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(r.created_at)}</td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {can('resolve_review') && isOpen && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAssignToSelf(r.id)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-zinc-700 px-2 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-zinc-800"
                            >
                              <UserCheck className="h-3 w-3" />
                              Claim
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveReview(r);
                                setResolutionForm({
                                  resolution: 'approve',
                                  reviewerNotes: r.reviewer_notes || '',
                                  dismiss: false
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white dark:bg-indigo-500"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Adjudicate
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination pagination={pagination} onPageChange={setPage} />
      </div>

      <Modal
        open={Boolean(activeReview)}
        onClose={() => setActiveReview(null)}
        title={`Adjudicate Review (${activeReview?.case_number || ''})`}
        description="Automated decision remains immutable in history; human resolution is recorded alongside audit events."
      >
        {activeReview && (
          <div className="space-y-5">
            <form onSubmit={handleAddNote} className="space-y-2 border-b border-slate-200 dark:border-zinc-800 pb-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Append Audit Note
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Record verification findings..."
                  className="flex-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={submitting || !noteText.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Add Note
                </button>
              </div>
            </form>

            <form onSubmit={handleResolve} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Human Resolution
                </label>
                <select
                  value={resolutionForm.resolution}
                  onChange={(e) =>
                    setResolutionForm((p) => ({ ...p, resolution: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
                >
                  <option value="approve">approve</option>
                  <option value="reject">reject</option>
                  <option value="request_info">request_info</option>
                  <option value="no_change">no_change</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Reviewer Notes
                </label>
                <textarea
                  rows={3}
                  value={resolutionForm.reviewerNotes}
                  onChange={(e) =>
                    setResolutionForm((p) => ({ ...p, reviewerNotes: e.target.value }))
                  }
                  placeholder="Explain the verified resolution rationale..."
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400">
                <input
                  type="checkbox"
                  checked={resolutionForm.dismiss}
                  onChange={(e) =>
                    setResolutionForm((p) => ({ ...p, dismiss: e.target.checked }))
                  }
                />
                Mark review as dismissed instead of resolved
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveReview(null)}
                  className="rounded-lg border border-slate-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white dark:bg-indigo-500 disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Submit Resolution'}
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Receipt, Search, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { transactionService } from '../../services/transaction.service.js';
import { formatCurrencyMinor, formatDateTime } from '../../utils/formatters.js';
import { Alert } from '../../components/common/Alert.jsx';
import { VerificationBadge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { HelpTip } from '../../components/common/HelpTip.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';

const SAMPLE_TX_IMPORT = [
  {
    externalCustomerRef: 'C-102',
    externalTransactionRef: 'ORD-501',
    transactionType: 'purchase',
    transactionStatus: 'completed',
    amountMinor: 12900,
    currency: 'USD',
    occurredAt: '2026-01-01T10:00:00Z',
    sourceSystem: 'orders-db',
    sourceRecordRef: 'T-501'
  }
];

export function TransactionsPage() {
  const { can } = useAuth();
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [importSummary, setImportSummary] = useState(null);

  const [filters, setFilters] = useState({
    externalTransactionRef: '',
    transactionType: '',
    transactionStatus: '',
    page: 1
  });

  const [selectedTx, setSelectedTx] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const [importJson, setImportJson] = useState(JSON.stringify(SAMPLE_TX_IMPORT, null, 2));
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState(null);

  const loadTransactions = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await transactionService.list({
        externalTransactionRef: filters.externalTransactionRef.trim() || undefined,
        transactionType: filters.transactionType || undefined,
        transactionStatus: filters.transactionStatus || undefined,
        page: filters.page,
        pageSize: 20
      });
      setRecords(res.data || []);
      setPagination(res.pagination || { page: 1, pageSize: 20, total: 0 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, [filters.transactionType, filters.transactionStatus, filters.page]);

  const handleSearch = (e) => {
    e.preventDefault();
    setFilters((p) => ({ ...p, page: 1 }));
    loadTransactions();
  };

  const handleImport = async (e) => {
    e.preventDefault();
    setImportError(null);
    let parsed;
    try {
      parsed = JSON.parse(importJson);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error('Payload must be a non-empty JSON array of transaction records.');
      }
    } catch (err) {
      setImportError({ message: err.message });
      return;
    }

    setImporting(true);
    try {
      const res = await transactionService.importBatch(parsed);
      setImportSummary(res);
      setShowImport(false);
      await loadTransactions();
    } catch (err) {
      setImportError(err);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div data-tour="transactions-header" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            <span>Transaction Records</span>
            <HelpTip
              label="Authoritative Ledger & Idempotency"
              text="Transactions are matched strictly by customer ownership during refund evaluation. Re-importing identical sourceSystem + sourceRecordRef entries skips duplicates automatically."
            />
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
            Authoritative order and payment records with SHA-256 integrity fingerprints.
          </p>
        </div>

        {can('import_records') && (
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Transactions
          </button>
        )}
      </div>

      {importSummary && (
        <Alert
          variant="success"
          title="Transaction Import Completed"
          message={`Inserted ${importSummary.insertedCount} new record(s); skipped ${importSummary.duplicateCount} duplicate(s).`}
          onDismiss={() => setImportSummary(null)}
        />
      )}

      <form
        data-tour="transactions-filters"
        onSubmit={handleSearch}
        className="grid gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 sm:grid-cols-4"
      >
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={filters.externalTransactionRef}
            onChange={(e) =>
              setFilters((p) => ({ ...p, externalTransactionRef: e.target.value }))
            }
            placeholder="Exact external transaction ref (e.g. ORD-501)..."
            className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 pl-9 pr-3 py-2 font-mono text-xs"
          />
        </div>
        <select
          value={filters.transactionType}
          onChange={(e) =>
            setFilters((p) => ({ ...p, transactionType: e.target.value, page: 1 }))
          }
          className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
        >
          <option value="">All Types</option>
          <option value="purchase">purchase</option>
          <option value="payment">payment</option>
          <option value="refund">refund</option>
          <option value="chargeback">chargeback</option>
        </select>
        <div className="flex gap-2">
          <select
            value={filters.transactionStatus}
            onChange={(e) =>
              setFilters((p) => ({ ...p, transactionStatus: e.target.value, page: 1 }))
            }
            className="flex-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="completed">completed</option>
            <option value="pending">pending</option>
            <option value="failed">failed</option>
            <option value="cancelled">cancelled</option>
            <option value="reversed">reversed</option>
          </select>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-zinc-800"
          >
            Filter
          </button>
        </div>
      </form>

      <Alert variant="error" message={error?.message} onDismiss={() => setError(null)} />

      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60">
        {loading ? (
          <div className="flex justify-center py-14">
            <LoadingSpinner label="Loading transactions..." />
          </div>
        ) : records.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Receipt}
              title="No transaction records found"
              description="Import authoritative purchase records so VERDICT can verify refund window eligibility."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Transaction Ref</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Occurred At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {records.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => setSelectedTx(tx)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/40"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                      {tx.external_transaction_ref}
                    </td>
                    <td className="px-4 py-3 font-mono">{tx.transaction_type}</td>
                    <td className="px-4 py-3">
                      <VerificationBadge status={tx.transaction_status} />
                    </td>
                    <td className="px-4 py-3 font-mono font-medium">
                      {formatCurrencyMinor(tx.amount_minor, tx.currency)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {tx.source_system}:{tx.source_record_ref}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(tx.occurred_at)}</td>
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

      {/* Transaction Detail Modal */}
      <Modal
        open={Boolean(selectedTx)}
        onClose={() => setSelectedTx(null)}
        title={`Transaction ${selectedTx?.external_transaction_ref || ''}`}
        description="Authoritative payload and cryptographic content hash."
      >
        {selectedTx && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-slate-500">Source System</p>
                <p className="font-mono font-medium">{selectedTx.source_system}</p>
              </div>
              <div>
                <p className="text-slate-500">Source Record Ref</p>
                <p className="font-mono font-medium">{selectedTx.source_record_ref}</p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-500">SHA-256 Content Hash</p>
                <p className="font-mono text-[11px] break-all">{selectedTx.content_hash}</p>
              </div>
            </div>
            <div>
              <p className="mb-1 text-slate-500">Raw Imported Payload</p>
              <pre className="overflow-x-auto rounded-lg bg-slate-50 dark:bg-zinc-950 p-3 font-mono text-[11px]">
                {JSON.stringify(selectedTx.raw_payload, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>

      {/* Import Modal */}
      <Modal
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Import Transaction Records"
        description="Idempotent JSON batch import (deduplicated by organization + sourceSystem + sourceRecordRef)."
      >
        <Alert
          variant="error"
          message={importError?.message}
          details={importError?.details}
          onDismiss={() => setImportError(null)}
          className="mb-4"
        />
        <form onSubmit={handleImport} className="space-y-4">
          <textarea
            rows={12}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 p-3 font-mono text-[11px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-lg border border-slate-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={importing}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white dark:bg-indigo-500 disabled:opacity-60"
            >
              {importing ? 'Importing...' : 'Submit Import'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

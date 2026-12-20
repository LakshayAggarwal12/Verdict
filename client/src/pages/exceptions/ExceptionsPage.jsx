import { useEffect, useState } from 'react';
import { AlertTriangle, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { exceptionService } from '../../services/exception.service.js';
import { formatDateTime } from '../../utils/formatters.js';
import { Alert } from '../../components/common/Alert.jsx';
import { VerificationBadge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { HelpTip } from '../../components/common/HelpTip.jsx';
import { LoadingSpinner } from '../../components/common/LoadingSpinner.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';

const SAMPLE_EX_IMPORT = [
  {
    externalCustomerRef: 'C-103',
    externalTransactionRef: 'ORD-502',
    exceptionCode: 'REFUND_EXTENSION',
    status: 'approved',
    extensionDays: 7,
    validFrom: '2026-01-01T00:00:00Z',
    validUntil: '2026-01-31T23:59:59Z',
    authorizedByRef: 'MGR-42',
    sourceSystem: 'exception-register-v1',
    sourceRecordRef: 'EXC-502',
    recordedAt: '2026-01-10T12:00:00Z'
  }
];

export function ExceptionsPage() {
  const { can } = useAuth();
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [importSummary, setImportSummary] = useState(null);

  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [selectedEx, setSelectedEx] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const [importJson, setImportJson] = useState(JSON.stringify(SAMPLE_EX_IMPORT, null, 2));
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState(null);

  const loadExceptions = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await exceptionService.list({
        status: statusFilter || undefined,
        page,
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
    loadExceptions();
  }, [statusFilter, page]);

  const handleImport = async (e) => {
    e.preventDefault();
    setImportError(null);
    let parsed;
    try {
      parsed = JSON.parse(importJson);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error('Payload must be a non-empty JSON array of exception entries.');
      }
    } catch (err) {
      setImportError({ message: err.message });
      return;
    }

    setImporting(true);
    try {
      const res = await exceptionService.importBatch(parsed);
      setImportSummary(res);
      setShowImport(false);
      await loadExceptions();
    } catch (err) {
      setImportError(err);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div data-tour="exceptions-header" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            <span>Exception Register</span>
            <HelpTip
              label="Verified Exception Checking"
              text="A customer claim of a manager extension only succeeds if an approved, date-valid entry exists here. Conflicting statuses for the same exceptionCode trigger automatic escalation."
            />
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
            Official manager-approved extensions and exceptions verified against policy rules.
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
            <option value="approved">approved</option>
            <option value="pending">pending</option>
            <option value="rejected">rejected</option>
            <option value="revoked">revoked</option>
          </select>

          {can('import_records') && (
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Exceptions
            </button>
          )}
        </div>
      </div>

      {importSummary && (
        <Alert
          variant="success"
          title="Exception Import Completed"
          message={`Inserted ${importSummary.insertedCount} new entry(ies); skipped ${importSummary.duplicateCount} duplicate(s).`}
          onDismiss={() => setImportSummary(null)}
        />
      )}

      <Alert variant="error" message={error?.message} onDismiss={() => setError(null)} />

      <div data-tour="exceptions-table" className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60">
        {loading ? (
          <div className="flex justify-center py-14">
            <LoadingSpinner label="Loading exception entries..." />
          </div>
        ) : records.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={AlertTriangle}
              title="No exception entries"
              description="Approved extensions recorded here allow VERDICT to override standard window rejections."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Exception Code</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Extension Days</th>
                  <th className="px-4 py-3">Authorized By</th>
                  <th className="px-4 py-3">Source Record</th>
                  <th className="px-4 py-3">Recorded At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {records.map((ex) => (
                  <tr
                    key={ex.id}
                    onClick={() => setSelectedEx(ex)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-800/40"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-zinc-100">
                      {ex.exception_code}
                    </td>
                    <td className="px-4 py-3">
                      <VerificationBadge status={ex.status} />
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {ex.extension_days !== null ? `+${ex.extension_days}d` : '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-zinc-300">
                      {ex.authorized_by_ref || '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {ex.source_system}:{ex.source_record_ref}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(ex.recorded_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination pagination={pagination} onPageChange={setPage} />
      </div>

      <Modal
        open={Boolean(selectedEx)}
        onClose={() => setSelectedEx(null)}
        title={`Exception ${selectedEx?.source_record_ref || ''}`}
        description="Authoritative exception register entry."
      >
        {selectedEx && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-slate-500">Valid From</p>
                <p>{formatDateTime(selectedEx.valid_from)}</p>
              </div>
              <div>
                <p className="text-slate-500">Valid Until</p>
                <p>{formatDateTime(selectedEx.valid_until)}</p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-500">SHA-256 Content Hash</p>
                <p className="font-mono text-[11px] break-all">{selectedEx.content_hash}</p>
              </div>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-slate-50 dark:bg-zinc-950 p-3 font-mono text-[11px]">
              {JSON.stringify(selectedEx.raw_payload, null, 2)}
            </pre>
          </div>
        )}
      </Modal>

      <Modal
        open={showImport}
        onClose={() => setShowImport(false)}
        title="Import Exception Entries"
        description="Idempotent JSON batch import into the official exception register."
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

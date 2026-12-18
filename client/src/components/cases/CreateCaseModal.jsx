import { useState } from 'react';
import { caseService } from '../../services/case.service.js';
import { Alert } from '../common/Alert.jsx';
import { LoadingSpinner } from '../common/LoadingSpinner.jsx';
import { Modal } from '../common/Modal.jsx';

export function CreateCaseModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({
    caseNumber: '',
    caseType: 'refund_request',
    subject: '',
    sourceChannel: 'web',
    externalReference: '',
    receivedAt: '',
    externalCustomerRef: '',
    customerDisplayName: '',
    customerEmail: '',
    message: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const hasCustomer =
        form.externalCustomerRef.trim() ||
        form.customerDisplayName.trim() ||
        form.customerEmail.trim();

      const payload = {
        caseType: form.caseType,
        sourceChannel: form.sourceChannel,
        message: form.message.trim(),
        ...(form.caseNumber.trim() ? { caseNumber: form.caseNumber.trim() } : {}),
        ...(form.subject.trim() ? { subject: form.subject.trim() } : {}),
        ...(form.externalReference.trim()
          ? { externalReference: form.externalReference.trim() }
          : {}),
        ...(form.receivedAt ? { receivedAt: new Date(form.receivedAt).toISOString() } : {}),
        ...(hasCustomer
          ? {
              customer: {
                ...(form.externalCustomerRef.trim()
                  ? { externalCustomerRef: form.externalCustomerRef.trim() }
                  : {}),
                ...(form.customerDisplayName.trim()
                  ? { displayName: form.customerDisplayName.trim() }
                  : {}),
                ...(form.customerEmail.trim() ? { email: form.customerEmail.trim() } : {})
              }
            }
          : {})
      };

      const created = await caseService.create(payload);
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
      title="Create Refund Case"
      description="Ingests a case and immutable initial customer message."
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
              Case Type
            </label>
            <select
              value={form.caseType}
              onChange={(e) => setForm((p) => ({ ...p, caseType: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
            >
              <option value="refund_request">refund_request</option>
              <option value="return_request">return_request</option>
              <option value="chargeback_dispute">chargeback_dispute</option>
              <option value="general_policy">general_policy</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Source Channel
            </label>
            <select
              value={form.sourceChannel}
              onChange={(e) => setForm((p) => ({ ...p, sourceChannel: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
            >
              <option value="web">web</option>
              <option value="email">email</option>
              <option value="api">api</option>
              <option value="manual">manual</option>
              <option value="test">test</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Case Number <span className="text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              value={form.caseNumber}
              onChange={(e) => setForm((p) => ({ ...p, caseNumber: e.target.value }))}
              placeholder="CASE-101"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Order / Transaction Ref <span className="text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              value={form.externalReference}
              onChange={(e) => setForm((p) => ({ ...p, externalReference: e.target.value }))}
              placeholder="ORD-501"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Subject
            </label>
            <input
              type="text"
              value={form.subject}
              onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
              placeholder="Refund request for order ORD-501"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
              Request Timestamp <span className="text-slate-400">(defaults to now)</span>
            </label>
            <input
              type="datetime-local"
              value={form.receivedAt}
              onChange={(e) => setForm((p) => ({ ...p, receivedAt: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-3.5 space-y-3">
          <p className="text-xs font-medium text-slate-700 dark:text-zinc-300">
            Customer Information (optional)
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={form.externalCustomerRef}
              onChange={(e) => setForm((p) => ({ ...p, externalCustomerRef: e.target.value }))}
              placeholder="Customer Ref (C-102)"
              className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-mono"
            />
            <input
              type="text"
              value={form.customerDisplayName}
              onChange={(e) => setForm((p) => ({ ...p, customerDisplayName: e.target.value }))}
              placeholder="Display Name"
              className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs"
            />
            <input
              type="email"
              value={form.customerEmail}
              onChange={(e) => setForm((p) => ({ ...p, customerEmail: e.target.value }))}
              placeholder="customer@example.com"
              className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
            Customer Message <span className="text-rose-500">*</span>
          </label>
          <textarea
            required
            rows={4}
            value={form.message}
            onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
            placeholder="Hi, I am requesting a refund for order ORD-501. The manager approved a 21-day extension..."
            className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {submitting ? <LoadingSpinner size="sm" label="Creating..." /> : 'Create Case'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

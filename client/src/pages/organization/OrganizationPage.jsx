import { useState } from 'react';
import { Building2, Shield, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { organizationService } from '../../services/organization.service.js';
import { ROLE_CAPABILITIES, USER_ROLES } from '../../utils/constants.js';
import { Alert } from '../../components/common/Alert.jsx';
import { Badge } from '../../components/common/Badge.jsx';

export function OrganizationPage() {
  const { session, can } = useAuth();
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'reviewer'
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [createdUsers, setCreatedUsers] = useState([]);

  const handleInvite = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await organizationService.inviteTeamMember({
        name: inviteForm.name.trim(),
        email: inviteForm.email.trim(),
        password: inviteForm.password,
        role: inviteForm.role
      });
      setCreatedUsers((prev) => [res.user, ...prev]);
      setInviteForm({ name: '', email: '', password: '', role: 'reviewer' });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div data-tour="org-page-header">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
          Organization & Team
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
          Tenant context, role-based access control, and administrator team provisioning.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Organization Profile */}
        <div data-tour="org-profile" className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Organization Profile
            </h2>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Organization Name</dt>
              <dd className="font-medium text-slate-900 dark:text-zinc-100">
                {session?.organizationName}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Slug</dt>
              <dd className="font-mono">{session?.organizationSlug}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Organization ID</dt>
              <dd className="font-mono text-[11px]">{session?.organizationId}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Settings</dt>
              <dd className="font-mono text-[11px]">
                {JSON.stringify(session?.organizationSettings || {})}
              </dd>
            </div>
          </dl>

          <div className="border-t border-slate-200 dark:border-zinc-800 pt-4 space-y-2 text-xs">
            <p className="font-semibold text-slate-900 dark:text-zinc-100">Current User Session</p>
            <div className="flex justify-between">
              <span className="text-slate-500">Name</span>
              <span>{session?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Email</span>
              <span className="font-mono">{session?.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Assigned Role</span>
              <Badge className="bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/60 dark:text-indigo-300 font-mono">
                {session?.role}
              </Badge>
            </div>
          </div>
        </div>

        {/* Admin User Provisioning */}
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Add Team Member
            </h2>
          </div>

          {!can('manage_users') ? (
            <Alert
              variant="info"
              message={`Only users with the "admin" role can add team members. Your role is "${session?.role}".`}
            />
          ) : (
            <>
              <Alert
                variant="error"
                message={error?.message}
                details={error?.details}
                onDismiss={() => setError(null)}
              />
              <form onSubmit={handleInvite} className="space-y-3 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-zinc-300">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={inviteForm.name}
                      onChange={(e) => setInviteForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Alex Reviewer"
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-zinc-300">
                      Role
                    </label>
                    <select
                      value={inviteForm.role}
                      onChange={(e) => setInviteForm((p) => ({ ...p, role: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono"
                    >
                      {USER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-zinc-300">
                      Work Email
                    </label>
                    <input
                      type="email"
                      required
                      value={inviteForm.email}
                      onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="alex@company.com"
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-zinc-300">
                      Temporary Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={inviteForm.password}
                      onChange={(e) => setInviteForm((p) => ({ ...p, password: e.target.value }))}
                      placeholder="Min 8 characters"
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-800 dark:bg-indigo-500 disabled:opacity-60"
                >
                  {submitting ? 'Creating user...' : 'Create Organization User'}
                </button>
              </form>
            </>
          )}

          {createdUsers.length > 0 && (
            <div className="border-t border-slate-200 dark:border-zinc-800 pt-3 space-y-2 text-xs">
              <p className="font-medium text-slate-700 dark:text-zinc-300">
                Users Created This Session
              </p>
              {createdUsers.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-zinc-950 px-3 py-2"
                >
                  <div>
                    <span className="font-medium">{u.name}</span>{' '}
                    <span className="font-mono text-slate-500">({u.email})</span>
                  </div>
                  <Badge className="font-mono bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {u.role}
                  </Badge>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Note: The backend currently exposes user creation via <code className="font-mono">POST /api/v1/auth/register</code> and profile lookup via <code className="font-mono">GET /api/v1/auth/me</code>; full directory listing (<code className="font-mono">GET /users</code>) and role mutation endpoints are not yet exposed by the API.
          </p>
        </div>
      </div>

      {/* RBAC Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-zinc-800 px-5 py-3.5">
          <Shield className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Organization RBAC Capabilities Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Capability</th>
                {USER_ROLES.map((r) => (
                  <th key={r} className="px-4 py-2.5 font-mono">
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {Object.entries(ROLE_CAPABILITIES).map(([cap, roles]) => (
                <tr key={cap}>
                  <td className="px-4 py-2.5 font-mono text-[11px]">{cap}</td>
                  {USER_ROLES.map((r) => (
                    <td key={r} className="px-4 py-2.5">
                      {roles.includes(r) ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">Yes</span>
                      ) : (
                        <span className="text-slate-300 dark:text-zinc-700">-</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

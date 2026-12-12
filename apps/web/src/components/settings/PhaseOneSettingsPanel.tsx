'use client';

import * as React from 'react';
import {
  Building2,
  Edit3,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { PERMISSIONS } from '@erp/shared';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import {
  Badge,
  ConfirmDialog,
  DataTable,
  DataTableColumn,
  ErrorState,
  FormField,
  SelectInput,
  TextInput,
} from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import { cn } from '@/lib/utils';

interface BranchRow {
  id: string;
  name: string;
  code: string;
  city: string | null;
  isPrimary: boolean;
  isActive: boolean;
}

interface RoleRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
}

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  status: 'ACTIVE' | 'DISABLED';
  role: { id: string; code: string; name: string };
  branch: { id: string; code: string; name: string } | null;
}

interface AuditRow {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  createdAt: string;
}

const ASSIGNABLE_PERMISSIONS = Object.values(PERMISSIONS).filter(
  (p) => p !== PERMISSIONS.ALL,
);

export interface PhaseOneSettingsPanelProps {
  initialTab?: 'users' | 'roles' | 'branches' | 'audit';
  onBranchesChanged?: () => void;
}

export function PhaseOneSettingsPanel({
  initialTab = 'users',
  onBranchesChanged,
}: PhaseOneSettingsPanelProps) {
  const { apiFetch, session } = useAuth();
  const { t } = useI18n();
  const { pushToast } = useToast();

  const isSuperAdmin = session?.user.roleCode === 'SUPER_ADMIN';
  const canEditRoles =
    isSuperAdmin ||
    Boolean(session?.user.permissions.includes(PERMISSIONS.ROLES_WRITE));

  const [tab, setTab] = React.useState<
    'users' | 'roles' | 'branches' | 'audit' | 'payments'
  >(initialTab);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Razorpay Payment Gateway Config (Super Admin)
  const [rzpStatus, setRzpStatus] = React.useState<{
    configured: boolean;
    mode: string;
    maskedKeyId: string | null;
    hasWebhookSecret: boolean;
    accountLabel: string | null;
  } | null>(null);
  const [rzpKeyId, setRzpKeyId] = React.useState('');
  const [rzpKeySecret, setRzpKeySecret] = React.useState('');
  const [rzpWebhookSecret, setRzpWebhookSecret] = React.useState('');
  const [rzpAccountLabel, setRzpAccountLabel] = React.useState('');
  const [savingRzp, setSavingRzp] = React.useState(false);

  const [branches, setBranches] = React.useState<BranchRow[]>([]);
  const [roles, setRoles] = React.useState<RoleRow[]>([]);
  const [users, setUsers] = React.useState<UserRow[]>([]);
  const [auditLogs, setAuditLogs] = React.useState<AuditRow[]>([]);

  // Create branch quick form (Super Admin)
  const [branchName, setBranchName] = React.useState('');
  const [branchCode, setBranchCode] = React.useState('');
  const [branchCity, setBranchCity] = React.useState('');
  const [creatingBranch, setCreatingBranch] = React.useState(false);

  // Create staff/user form
  const [userName, setUserName] = React.useState('');
  const [userEmail, setUserEmail] = React.useState('');
  const [userPhone, setUserPhone] = React.useState('');
  const [userPassword, setUserPassword] = React.useState('');
  const [userRoleId, setUserRoleId] = React.useState('');
  const [userBranchId, setUserBranchId] = React.useState('');
  const [creatingUser, setCreatingUser] = React.useState(false);

  // Edit staff role / branch / details
  const [editingUser, setEditingUser] = React.useState<UserRow | null>(null);
  const [editFullName, setEditFullName] = React.useState('');
  const [editPhone, setEditPhone] = React.useState('');
  const [editRoleId, setEditRoleId] = React.useState('');
  const [editBranchId, setEditBranchId] = React.useState('');
  const [savingUserEdit, setSavingUserEdit] = React.useState(false);

  // Role permission manager & custom role creation
  const [editingRole, setEditingRole] = React.useState<RoleRow | null>(null);
  const [rolePermsDraft, setRolePermsDraft] = React.useState<string[]>([]);
  const [savingRolePerms, setSavingRolePerms] = React.useState(false);
  const [newRoleCode, setNewRoleCode] = React.useState('');
  const [newRoleName, setNewRoleName] = React.useState('');
  const [newRoleDesc, setNewRoleDesc] = React.useState('');
  const [newRolePerms, setNewRolePerms] = React.useState<string[]>([
    PERMISSIONS.BRANCHES_READ,
    PERMISSIONS.ACADEMICS_READ,
  ]);
  const [creatingRole, setCreatingRole] = React.useState(false);

  const [statusTarget, setStatusTarget] = React.useState<UserRow | null>(null);

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bRes, rRes, uRes, aRes, rzpRes] = await Promise.allSettled([
        apiFetch<BranchRow[]>('/branches'),
        apiFetch<RoleRow[]>('/roles'),
        apiFetch<UserRow[]>('/users'),
        apiFetch<{ items: AuditRow[] }>('/audit?limit=50'),
        isSuperAdmin
          ? apiFetch<{
              configured: boolean;
              mode: string;
              maskedKeyId: string | null;
              hasWebhookSecret: boolean;
              accountLabel: string | null;
            }>('/fees/razorpay/config')
          : Promise.resolve(null),
      ]);
      if (rzpRes.status === 'fulfilled' && rzpRes.value) {
        setRzpStatus(rzpRes.value);
        setRzpAccountLabel(rzpRes.value.accountLabel ?? '');
      }

      if (bRes.status === 'fulfilled') {
        setBranches(bRes.value);
        if (!userBranchId && bRes.value[0]) {
          setUserBranchId(bRes.value[0].id);
        }
      }
      if (rRes.status === 'fulfilled') {
        setRoles(rRes.value);
        if (!userRoleId && rRes.value[0]) {
          const nonSuper = rRes.value.find((r) => r.code !== 'SUPER_ADMIN');
          setUserRoleId((nonSuper ?? rRes.value[0]).id);
        }
      }
      if (uRes.status === 'fulfilled') {
        setUsers(uRes.value);
      }
      if (aRes.status === 'fulfilled') {
        setAuditLogs(aRes.value.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, userBranchId, userRoleId]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim() || !branchCode.trim()) return;
    setCreatingBranch(true);
    try {
      await apiFetch('/branches', {
        method: 'POST',
        body: JSON.stringify({
          name: branchName.trim(),
          code: branchCode.trim().toUpperCase(),
          city: branchCity.trim() || undefined,
        }),
      });
      setBranchName('');
      setBranchCode('');
      setBranchCity('');
      pushToast({ variant: 'success', title: 'Branch created' });
      onBranchesChanged?.();
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot create branch',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setCreatingBranch(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !userEmail.trim() || userPassword.length < 8) {
      pushToast({
        variant: 'warning',
        title: 'Validation',
        description: 'Name, email, and password (min 8 chars) are required.',
      });
      return;
    }
    setCreatingUser(true);
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: userName.trim(),
          email: userEmail.trim().toLowerCase(),
          phone: userPhone.trim() || undefined,
          password: userPassword,
          roleId: userRoleId,
          branchId: userBranchId || undefined,
        }),
      });
      setUserName('');
      setUserEmail('');
      setUserPhone('');
      setUserPassword('');
      pushToast({ variant: 'success', title: 'Staff / user created' });
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot create user',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setCreatingUser(false);
    }
  };

  const openEditUser = (u: UserRow) => {
    setEditingUser(u);
    setEditFullName(u.fullName);
    setEditPhone(u.phone ?? '');
    setEditRoleId(u.role.id);
    setEditBranchId(u.branch?.id ?? '');
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !editFullName.trim()) return;
    setSavingUserEdit(true);
    try {
      await apiFetch(`/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editFullName.trim(),
          phone: editPhone.trim(),
          ...(editingUser.id !== session?.user.id
            ? { roleId: editRoleId }
            : {}),
          ...(isSuperAdmin && editBranchId ? { branchId: editBranchId } : {}),
        }),
      });
      pushToast({
        variant: 'success',
        title: 'Staff assignment updated',
        description: 'Permissions and branch scope refreshed.',
      });
      setEditingUser(null);
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleToggleUserStatus = async () => {
    if (!statusTarget) return;
    const nextStatus = statusTarget.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    try {
      await apiFetch(`/users/${statusTarget.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      pushToast({
        variant: nextStatus === 'DISABLED' ? 'warning' : 'success',
        title: `Account ${nextStatus.toLowerCase()}`,
      });
      setStatusTarget(null);
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    }
  };

  const openEditRolePerms = (role: RoleRow) => {
    setEditingRole(role);
    setRolePermsDraft([...role.permissions]);
  };

  const toggleDraftPerm = (perm: string) => {
    setRolePermsDraft((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const handleSaveRolePerms = async () => {
    if (!editingRole || rolePermsDraft.length === 0) {
      pushToast({
        variant: 'warning',
        title: 'Validation',
        description: 'Select at least one permission.',
      });
      return;
    }
    setSavingRolePerms(true);
    try {
      await apiFetch(`/roles/${editingRole.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ permissions: rolePermsDraft }),
      });
      pushToast({
        variant: 'success',
        title: `Updated permissions for ${editingRole.name}`,
      });
      setEditingRole(null);
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot update permissions',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setSavingRolePerms(false);
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleCode.trim() || !newRoleName.trim() || newRolePerms.length === 0) {
      pushToast({
        variant: 'warning',
        title: 'Validation',
        description: 'Role code, name, and at least one permission are required.',
      });
      return;
    }
    setCreatingRole(true);
    try {
      await apiFetch('/roles', {
        method: 'POST',
        body: JSON.stringify({
          code: newRoleCode.trim().toUpperCase(),
          name: newRoleName.trim(),
          description: newRoleDesc.trim() || undefined,
          permissions: newRolePerms,
        }),
      });
      setNewRoleCode('');
      setNewRoleName('');
      setNewRoleDesc('');
      pushToast({ variant: 'success', title: 'Custom role created' });
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot create role',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setCreatingRole(false);
    }
  };

  const assignableRoles = roles.filter(
    (r) => isSuperAdmin || r.code !== 'SUPER_ADMIN',
  );

  const branchCols: DataTableColumn<BranchRow>[] = [
    { key: 'name', header: 'Branch', cell: (r) => <span className="font-bold">{r.name}</span> },
    { key: 'code', header: 'Code', cell: (r) => <Badge variant="purple">{r.code}</Badge> },
    { key: 'city', header: 'City', cell: (r) => r.city ?? '—' },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge variant={r.isActive ? 'success' : 'coral'}>
          {r.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
  ];

  const userCols: DataTableColumn<UserRow>[] = [
    {
      key: 'fullName',
      header: 'Staff / User',
      sortable: true,
      sortValue: (r) => r.fullName,
      cell: (r) => (
        <div>
          <p className="font-bold">{r.fullName}</p>
          <p className="text-xs text-[var(--erp-ink-muted)]">{r.email}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Role', cell: (r) => <Badge variant="purple">{r.role.code}</Badge> },
    { key: 'branch', header: 'Branch', cell: (r) => r.branch?.name ?? 'Tenant Wide' },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge variant={r.status === 'ACTIVE' ? 'success' : 'coral'}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: 'Actions',
      cell: (r) =>
        r.role.code === 'SUPER_ADMIN' && !isSuperAdmin ? (
          <Badge variant="cream">Protected</Badge>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => openEditUser(r)}
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </DimensionalButton>
            {r.id !== session?.user.id ? (
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => setStatusTarget(r)}
              >
                {r.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
              </DimensionalButton>
            ) : null}
          </div>
        ),
    },
  ];

  const auditCols: DataTableColumn<AuditRow>[] = [
    { key: 'action', header: 'Action', cell: (r) => <Badge variant="purple">{r.action}</Badge> },
    { key: 'resource', header: 'Resource', cell: (r) => r.resourceType },
    {
      key: 'createdAt',
      header: 'Timestamp',
      cell: (r) => new Date(r.createdAt).toLocaleString(),
    },
  ];

  return (
    <section className="space-y-5">
      <SectionHeader
        eyebrow="Phase 1 + Phase 3 • Staff & RBAC Control"
        title={t.settings.title}
        description={t.settings.subtitle}
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['users', t.settings.tabUsers],
            ['roles', t.settings.tabRoles],
            ['branches', t.settings.tabBranches],
            ['audit', t.settings.tabAudit],
            ...(isSuperAdmin
              ? ([['payments', 'Razorpay Gateway']] as const)
              : []),
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'rounded-2xl px-4 py-2 text-xs font-bold transition-all',
              tab === id
                ? 'bg-gradient-to-b from-[var(--erp-purple-top)] to-[var(--erp-purple)] text-white shadow-[var(--erp-shadow-btn-purple)]'
                : 'border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] text-[var(--erp-ink-muted)] shadow-[var(--erp-shadow-layer)] hover:text-[var(--erp-ink)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState
          title="API Error"
          description={error}
          retryLabel={t.states.retryCta}
          onRetry={() => void loadData()}
        />
      ) : null}

      {tab === 'users' ? (
        <div className="space-y-5">
          {editingUser ? (
            <SurfaceCard elevation="pop">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                  Edit Staff Assignment • {editingUser.email}
                </h3>
                <DimensionalButton
                  variant="cream"
                  size="sm"
                  onClick={() => setEditingUser(null)}
                >
                  Cancel
                </DimensionalButton>
              </div>
              <form
                onSubmit={handleSaveUserEdit}
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <FormField id="eu-name" label="Full Name" required>
                  <TextInput
                    id="eu-name"
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                  />
                </FormField>
                <FormField id="eu-phone" label="Phone">
                  <TextInput
                    id="eu-phone"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                  />
                </FormField>
                <FormField id="eu-role" label="Assign Role">
                  <SelectInput
                    id="eu-role"
                    value={editRoleId}
                    disabled={editingUser.id === session?.user.id}
                    onChange={(e) => setEditRoleId(e.target.value)}
                  >
                    {assignableRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.code})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
                <FormField id="eu-branch" label="Assign Branch">
                  <SelectInput
                    id="eu-branch"
                    value={editBranchId}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setEditBranchId(e.target.value)}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
                <div className="flex justify-end sm:col-span-2 lg:col-span-4">
                  <DimensionalButton
                    type="submit"
                    variant="purple"
                    loading={savingUserEdit}
                  >
                    Save Staff Assignment
                  </DimensionalButton>
                </div>
              </form>
            </SurfaceCard>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <DataTable
                rows={users}
                getRowId={(r) => r.id}
                columns={userCols}
                loading={loading}
                searchPlaceholder="Search staff by name or email..."
                searchPredicate={(r, q) =>
                  r.fullName.toLowerCase().includes(q) ||
                  r.email.toLowerCase().includes(q)
                }
                filters={[
                  {
                    key: 'role',
                    allLabel: 'All Roles',
                    options: roles.map((r) => ({ label: r.code, value: r.code })),
                    predicate: (r, v) => r.role.code === v,
                  },
                  {
                    key: 'status',
                    allLabel: 'All Statuses',
                    options: [
                      { label: 'Active', value: 'ACTIVE' },
                      { label: 'Disabled', value: 'DISABLED' },
                    ],
                    predicate: (r, v) => r.status === v,
                  },
                ]}
                emptyTitle={t.states.emptyTitle}
              />
            </div>

            <SurfaceCard elevation="pop">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[var(--erp-ink)]">
                <Users className="h-4 w-4 text-[var(--erp-purple)]" aria-hidden="true" />
                Add Staff / User
              </h3>
              <form onSubmit={handleCreateUser} className="mt-4 space-y-3">
                <FormField id="u-name" label="Full Name" required>
                  <TextInput
                    id="u-name"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="Enter full name"
                  />
                </FormField>
                <FormField id="u-email" label="Email" required>
                  <TextInput
                    id="u-email"
                    type="email"
                    value={userEmail}
                    onChange={(e) => setUserEmail(e.target.value)}
                    placeholder="staff@institute.edu"
                  />
                </FormField>
                <FormField id="u-phone" label="Phone">
                  <TextInput
                    id="u-phone"
                    value={userPhone}
                    onChange={(e) => setUserPhone(e.target.value)}
                    placeholder="+91-9876543210"
                  />
                </FormField>
                <FormField id="u-pass" label="Password (min 8)" required>
                  <TextInput
                    id="u-pass"
                    type="password"
                    value={userPassword}
                    onChange={(e) => setUserPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </FormField>
                <FormField id="u-role" label="Assign Role" required>
                  <SelectInput
                    id="u-role"
                    value={userRoleId}
                    onChange={(e) => setUserRoleId(e.target.value)}
                  >
                    {assignableRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.code})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
                <FormField id="u-branch" label="Assign Branch">
                  <SelectInput
                    id="u-branch"
                    value={userBranchId}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setUserBranchId(e.target.value)}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={creatingUser}
                  className="w-full"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create Staff Account
                </DimensionalButton>
              </form>
            </SurfaceCard>
          </div>
        </div>
      ) : null}

      {tab === 'roles' ? (
        <div className="space-y-5">
          {editingRole && canEditRoles ? (
            <SurfaceCard elevation="pop">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--erp-border-subtle)] pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                    Manage Permissions • {editingRole.name} ({editingRole.code})
                  </h3>
                  <p className="text-xs text-[var(--erp-ink-muted)]">
                    Toggle module permissions below. Changes apply on users&apos; next refresh/login.
                  </p>
                </div>
                <div className="flex gap-2">
                  <DimensionalButton
                    variant="cream"
                    size="sm"
                    onClick={() => setEditingRole(null)}
                  >
                    Cancel
                  </DimensionalButton>
                  <DimensionalButton
                    variant="purple"
                    size="sm"
                    loading={savingRolePerms}
                    onClick={() => void handleSaveRolePerms()}
                  >
                    Save Permissions
                  </DimensionalButton>
                </div>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {ASSIGNABLE_PERMISSIONS.map((perm) => {
                  const checked = rolePermsDraft.includes(perm);
                  return (
                    <label
                      key={perm}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors',
                        checked
                          ? 'border-[var(--erp-purple)]/40 bg-[var(--erp-purple-soft)] text-[var(--erp-ink)]'
                          : 'border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] text-[var(--erp-ink-muted)]',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDraftPerm(perm)}
                        className="accent-[var(--erp-purple)]"
                      />
                      <span>{perm}</span>
                    </label>
                  );
                })}
              </div>
            </SurfaceCard>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {roles.map((role) => (
              <SurfaceCard key={role.id} elevation="pop" className="flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--erp-ink)]">
                      <ShieldCheck className="h-4 w-4 text-[var(--erp-purple)]" aria-hidden="true" />
                      {role.name}
                    </span>
                    <Badge variant={role.isSystem ? 'purple' : 'cream'}>
                      {role.code}
                    </Badge>
                  </div>
                  {role.description ? (
                    <p className="mt-2 text-xs text-[var(--erp-ink-muted)]">
                      {role.description}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {role.permissions.slice(0, 8).map((perm) => (
                      <Badge key={perm} variant="cream">
                        {perm}
                      </Badge>
                    ))}
                    {role.permissions.length > 8 ? (
                      <Badge variant="purple">
                        +{role.permissions.length - 8} more
                      </Badge>
                    ) : null}
                  </div>
                </div>

                {canEditRoles && role.code !== 'SUPER_ADMIN' ? (
                  <div className="pt-1">
                    <DimensionalButton
                      variant="cream"
                      size="sm"
                      onClick={() => openEditRolePerms(role)}
                      className="w-full"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      Manage Permissions
                    </DimensionalButton>
                  </div>
                ) : null}
              </SurfaceCard>
            ))}
          </div>

          {canEditRoles ? (
            <SurfaceCard elevation="pop">
              <h3 className="mb-3 text-base font-extrabold text-[var(--erp-ink)]">
                Create Custom Role
              </h3>
              <form onSubmit={handleCreateCustomRole} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField id="nr-code" label="Role Code" required>
                    <TextInput
                      id="nr-code"
                      value={newRoleCode}
                      onChange={(e) => setNewRoleCode(e.target.value)}
                      placeholder="LAB_COORDINATOR"
                    />
                  </FormField>
                  <FormField id="nr-name" label="Role Name" required>
                    <TextInput
                      id="nr-name"
                      value={newRoleName}
                      onChange={(e) => setNewRoleName(e.target.value)}
                      placeholder="Lab Coordinator"
                    />
                  </FormField>
                  <FormField id="nr-desc" label="Description">
                    <TextInput
                      id="nr-desc"
                      value={newRoleDesc}
                      onChange={(e) => setNewRoleDesc(e.target.value)}
                      placeholder="Batch & practical lab oversight"
                    />
                  </FormField>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ASSIGNABLE_PERMISSIONS.slice(0, 12).map((perm) => {
                    const checked = newRolePerms.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        onClick={() =>
                          setNewRolePerms((prev) =>
                            prev.includes(perm)
                              ? prev.filter((p) => p !== perm)
                              : [...prev, perm],
                          )
                        }
                        className={cn(
                          'rounded-xl px-2.5 py-1 text-xs font-bold',
                          checked
                            ? 'bg-[var(--erp-purple)] text-white'
                            : 'border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] text-[var(--erp-ink-muted)]',
                        )}
                      >
                        {perm}
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-end">
                  <DimensionalButton
                    type="submit"
                    variant="purple"
                    loading={creatingRole}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create Role
                  </DimensionalButton>
                </div>
              </form>
            </SurfaceCard>
          ) : null}
        </div>
      ) : null}

      {tab === 'branches' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className={isSuperAdmin ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <DataTable
              rows={branches}
              getRowId={(r) => r.id}
              columns={branchCols}
              loading={loading}
              searchPlaceholder="Search branches..."
              searchPredicate={(r, q) =>
                r.name.toLowerCase().includes(q) ||
                r.code.toLowerCase().includes(q)
              }
              emptyTitle={t.states.emptyTitle}
            />
          </div>

          {isSuperAdmin ? (
            <SurfaceCard elevation="pop">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[var(--erp-ink)]">
                <Building2 className="h-4 w-4 text-[var(--erp-purple)]" aria-hidden="true" />
                Quick Add Branch
              </h3>
              <form onSubmit={handleCreateBranch} className="mt-4 space-y-3">
                <FormField id="br-name" label="Branch Name" required>
                  <TextInput
                    id="br-name"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="Pune Campus"
                  />
                </FormField>
                <FormField id="br-code" label="Branch Code" required>
                  <TextInput
                    id="br-code"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    placeholder="PUN-02"
                  />
                </FormField>
                <FormField id="br-city" label="City">
                  <TextInput
                    id="br-city"
                    value={branchCity}
                    onChange={(e) => setBranchCity(e.target.value)}
                    placeholder="Pune"
                  />
                </FormField>
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  loading={creatingBranch}
                  className="w-full"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create Branch
                </DimensionalButton>
              </form>
            </SurfaceCard>
          ) : null}
        </div>
      ) : null}

      {tab === 'audit' ? (
        <DataTable
          rows={auditLogs}
          getRowId={(r) => r.id}
          columns={auditCols}
          loading={loading}
          searchPlaceholder="Search audit action..."
          searchPredicate={(r, q) =>
            r.action.toLowerCase().includes(q) ||
            r.resourceType.toLowerCase().includes(q)
          }
          emptyTitle={t.states.emptyTitle}
        />
      ) : null}

      {tab === 'payments' && isSuperAdmin ? (
        <SurfaceCard elevation="pop" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
                Razorpay Payment Gateway (Institute Bank Settlement)
              </h3>
              <p className="text-xs text-[var(--erp-ink-muted)]">
                Connect your Razorpay Merchant Account so student fee payments
                settle directly to your institute bank account.
              </p>
            </div>
            <Badge
              variant={
                rzpStatus?.mode === 'LIVE_TENANT'
                  ? 'success'
                  : rzpStatus?.mode === 'TEST_TENANT' ||
                      rzpStatus?.mode === 'ENV_CONFIGURED'
                    ? 'warning'
                    : 'cream'
              }
            >
              {rzpStatus?.mode === 'LIVE_TENANT'
                ? 'Live Connected'
                : rzpStatus?.mode === 'TEST_TENANT'
                  ? 'Test Mode Connected'
                  : rzpStatus?.mode === 'ENV_CONFIGURED'
                    ? 'Connected via Server .env'
                    : 'Sandbox Demo Mode'}
            </Badge>
          </div>

          <div className="rounded-xl border border-[var(--erp-border-subtle)] bg-[var(--cream)]/60 p-3 text-xs text-[var(--erp-ink-muted)]">
            <p className="font-bold text-[var(--g900)]">
              How to connect your bank account:
            </p>
            <p className="mt-1">
              1. Sign in at <strong>dashboard.razorpay.com</strong> and add your
              institute bank account under KYC / Settlements.
              <br />
              2. Open <strong>Account &amp; Settings → API Keys</strong> and
              generate your Key ID (<code>rzp_test_...</code> or{' '}
              <code>rzp_live_...</code>) &amp; Key Secret.
              <br />
              3. Paste them below — your Key Secret is encrypted with AES-256-GCM
              before saving.
            </p>
            {rzpStatus?.maskedKeyId ? (
              <p className="mt-2 font-bold text-[var(--g800)]">
                Active Key: {rzpStatus.maskedKeyId}
                {rzpStatus.accountLabel
                  ? ` • ${rzpStatus.accountLabel}`
                  : ''}
              </p>
            ) : null}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingRzp(true);
              try {
                const updated = await apiFetch<typeof rzpStatus>(
                  '/fees/razorpay/config',
                  {
                    method: 'PUT',
                    body: JSON.stringify({
                      keyId: rzpKeyId.trim(),
                      keySecret: rzpKeySecret.trim(),
                      webhookSecret: rzpWebhookSecret.trim() || undefined,
                      accountLabel: rzpAccountLabel.trim() || undefined,
                    }),
                  },
                );
                setRzpStatus(updated);
                setRzpKeySecret('');
                setRzpWebhookSecret('');
                pushToast({
                  variant: 'success',
                  title: 'Razorpay Account Connected',
                  description:
                    'Student fee payments will now use your Razorpay credentials.',
                });
              } catch (err) {
                pushToast({
                  variant: 'error',
                  title: 'Failed to connect Razorpay',
                  description:
                    err instanceof Error ? err.message : 'Request failed.',
                });
              } finally {
                setSavingRzp(false);
              }
            }}
            className="grid gap-3 md:grid-cols-2"
          >
            <FormField id="rzp-key-id" label="Razorpay Key ID" required>
              <TextInput
                id="rzp-key-id"
                value={rzpKeyId}
                onChange={(e) => setRzpKeyId(e.target.value)}
                placeholder="rzp_test_... or rzp_live_..."
                required
              />
            </FormField>

            <FormField id="rzp-key-secret" label="Razorpay Key Secret" required>
              <TextInput
                id="rzp-key-secret"
                type="password"
                value={rzpKeySecret}
                onChange={(e) => setRzpKeySecret(e.target.value)}
                placeholder="Enter Key Secret (encrypted on save)"
                required
              />
            </FormField>

            <FormField
              id="rzp-label"
              label="Settlement Account Label (optional)"
            >
              <TextInput
                id="rzp-label"
                value={rzpAccountLabel}
                onChange={(e) => setRzpAccountLabel(e.target.value)}
                placeholder="e.g., VIORA Main HDFC Current A/C"
              />
            </FormField>

            <FormField
              id="rzp-webhook-secret"
              label="Webhook Secret (optional)"
            >
              <TextInput
                id="rzp-webhook-secret"
                type="password"
                value={rzpWebhookSecret}
                onChange={(e) => setRzpWebhookSecret(e.target.value)}
                placeholder="Optional webhook verification secret"
              />
            </FormField>

            <div className="flex flex-wrap items-center gap-2 md:col-span-2">
              <DimensionalButton
                variant="purple"
                size="sm"
                type="submit"
                loading={savingRzp}
              >
                Save &amp; Connect Razorpay
              </DimensionalButton>
              {rzpStatus?.configured ? (
                <DimensionalButton
                  variant="coral"
                  size="sm"
                  type="button"
                  onClick={async () => {
                    try {
                      const updated = await apiFetch<typeof rzpStatus>(
                        '/fees/razorpay/config',
                        { method: 'DELETE' },
                      );
                      setRzpStatus(updated);
                      setRzpKeyId('');
                      pushToast({
                        variant: 'warning',
                        title: 'Razorpay Disconnected',
                        description:
                          'Reverted to server .env or Sandbox Demo mode.',
                      });
                    } catch (err) {
                      pushToast({
                        variant: 'error',
                        title: 'Disconnect failed',
                        description:
                          err instanceof Error ? err.message : 'Request failed.',
                      });
                    }
                  }}
                >
                  Disconnect
                </DimensionalButton>
              ) : null}
            </div>
          </form>
        </SurfaceCard>
      ) : null}

      <ConfirmDialog
        open={statusTarget !== null}
        tone={statusTarget?.status === 'ACTIVE' ? 'coral' : 'purple'}
        title={
          statusTarget?.status === 'ACTIVE'
            ? 'Disable User Account'
            : 'Activate User Account'
        }
        description={
          statusTarget
            ? `Confirm status change for ${statusTarget.fullName} (${statusTarget.email}).`
            : ''
        }
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => void handleToggleUserStatus()}
      />
    </section>
  );
}

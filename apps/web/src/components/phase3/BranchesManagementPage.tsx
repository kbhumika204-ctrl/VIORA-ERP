'use client';

import * as React from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Edit3,
  GraduationCap,
  IndianRupee,
  Layers,
  Mail,
  MapPin,
  Phone,
  Plus,
  Power,
  Users,
} from 'lucide-react';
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
  TextInput,
} from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { SummaryStatGrid } from './SummaryStatGrid';

export interface BranchStats {
  studentCount: number;
  staffCount: number;
  facultyCount: number;
  batchCount: number;
  activeBatchCount: number;
  enrolledStudentCount: number;
  feeAgreedTotal: number;
  feeCollectedTotal: number;
}

export interface BranchItem {
  id: string;
  name: string;
  code: string;
  city: string | null;
  state: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  isPrimary: boolean;
  isActive: boolean;
  stats: BranchStats;
}

interface BranchProfileDetail extends BranchItem {
  batches: Array<{
    id: string;
    code: string;
    name: string;
    timingLabel: string;
    daysOfWeek: string[];
    capacity: number;
    status: string;
    course: { id: string; code: string; name: string };
    facultyProfile: {
      id: string;
      employeeCode: string;
      user: { fullName: string };
    } | null;
    _count: { enrollments: number };
  }>;
  faculty: Array<{
    id: string;
    employeeCode: string;
    specialization: string;
    status: string;
    isMultiBranchApproved: boolean;
    isPrimaryAssignment: boolean;
    user: { id: string; fullName: string; email: string; phone: string | null };
  }>;
  staff: Array<{
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    status: string;
    role: { id: string; code: string; name: string };
  }>;
}

export interface BranchesManagementPageProps {
  onBranchesChanged?: () => void;
}

export function BranchesManagementPage({
  onBranchesChanged,
}: BranchesManagementPageProps) {
  const { apiFetch, session } = useAuth();
  const { pushToast } = useToast();

  const isSuperAdmin = session?.user.roleCode === 'SUPER_ADMIN';

  const [branches, setBranches] = React.useState<BranchItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [selectedProfile, setSelectedProfile] =
    React.useState<BranchProfileDetail | null>(null);
  const [loadingProfile, setLoadingProfile] = React.useState(false);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingBranch, setEditingBranch] = React.useState<BranchItem | null>(
    null,
  );
  const [saving, setSaving] = React.useState(false);

  const [name, setName] = React.useState('');
  const [code, setCode] = React.useState('');
  const [city, setCity] = React.useState('');
  const [stateName, setStateName] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');

  const [statusTarget, setStatusTarget] = React.useState<BranchItem | null>(
    null,
  );

  const loadBranches = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<BranchItem[]>('/branches');
      setBranches(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load branches');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  React.useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  const openProfile = async (branchId: string) => {
    setLoadingProfile(true);
    try {
      const detail = await apiFetch<BranchProfileDetail>(
        `/branches/${branchId}`,
      );
      setSelectedProfile(detail);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot open branch profile',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setLoadingProfile(false);
    }
  };

  const openCreateForm = () => {
    setEditingBranch(null);
    setName('');
    setCode('');
    setCity('');
    setStateName('');
    setAddress('');
    setPhone('');
    setEmail('');
    setFormOpen(true);
  };

  const openEditForm = (branch: BranchItem) => {
    setEditingBranch(branch);
    setName(branch.name);
    setCode(branch.code);
    setCity(branch.city ?? '');
    setStateName(branch.state ?? '');
    setAddress(branch.address ?? '');
    setPhone(branch.phone ?? '');
    setEmail(branch.email ?? '');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || (!editingBranch && !code.trim())) {
      pushToast({
        variant: 'warning',
        title: 'Validation',
        description: 'Branch name and code are required.',
      });
      return;
    }

    setSaving(true);
    try {
      if (editingBranch) {
        await apiFetch(`/branches/${editingBranch.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            city: city.trim(),
            state: stateName.trim(),
            address: address.trim(),
            phone: phone.trim(),
            email: email.trim() || undefined,
          }),
        });
        pushToast({ variant: 'success', title: 'Branch updated' });
      } else {
        await apiFetch('/branches', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            code: code.trim().toUpperCase(),
            city: city.trim() || undefined,
            state: stateName.trim() || undefined,
            address: address.trim() || undefined,
            phone: phone.trim() || undefined,
            email: email.trim() || undefined,
          }),
        });
        pushToast({ variant: 'success', title: 'Branch created' });
      }

      setFormOpen(false);
      setEditingBranch(null);
      await loadBranches();
      if (selectedProfile && editingBranch?.id === selectedProfile.id) {
        await openProfile(selectedProfile.id);
      }
      onBranchesChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Branch save failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!statusTarget) return;
    try {
      await apiFetch(`/branches/${statusTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !statusTarget.isActive }),
      });
      pushToast({
        variant: statusTarget.isActive ? 'warning' : 'success',
        title: statusTarget.isActive ? 'Branch deactivated' : 'Branch activated',
      });
      const updatedId = statusTarget.id;
      setStatusTarget(null);
      await loadBranches();
      if (selectedProfile?.id === updatedId) {
        await openProfile(updatedId);
      }
      onBranchesChanged?.();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    }
  };

  const totalStudents = branches.reduce(
    (s, b) => s + b.stats.studentCount,
    0,
  );
  const totalCollected = branches.reduce(
    (s, b) => s + b.stats.feeCollectedTotal,
    0,
  );
  const activeCount = branches.filter((b) => b.isActive).length;

  const columns: DataTableColumn<BranchItem>[] = [
    {
      key: 'name',
      header: 'Branch',
      sortable: true,
      sortValue: (r) => r.name,
      cell: (r) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--erp-ink)]">{r.name}</span>
            {r.isPrimary ? <Badge variant="purple">Primary</Badge> : null}
          </div>
          <p className="text-xs text-[var(--erp-ink-muted)]">
            {[r.city, r.state].filter(Boolean).join(', ') || 'Location not set'}
          </p>
        </div>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      sortable: true,
      sortValue: (r) => r.code,
      cell: (r) => <Badge variant="purple">{r.code}</Badge>,
    },
    {
      key: 'students',
      header: 'Students / Batches',
      sortable: true,
      sortValue: (r) => r.stats.studentCount,
      cell: (r) => (
        <div className="text-xs">
          <p className="font-bold text-[var(--erp-ink)]">
            {r.stats.studentCount} students ({r.stats.enrolledStudentCount}{' '}
            enrolled)
          </p>
          <p className="text-[var(--erp-ink-muted)]">
            {r.stats.activeBatchCount} active / {r.stats.batchCount} batches
          </p>
        </div>
      ),
    },
    {
      key: 'collection',
      header: 'Fee Collection',
      sortable: true,
      sortValue: (r) => r.stats.feeCollectedTotal,
      cell: (r) => (
        <div className="text-xs">
          <p className="font-extrabold text-[var(--erp-ink)]">
            ₹ {r.stats.feeCollectedTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-[var(--erp-ink-muted)]">
            of ₹ {r.stats.feeAgreedTotal.toLocaleString('en-IN')}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge variant={r.isActive ? 'success' : 'coral'}>
          {r.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <DimensionalButton
            variant="cream"
            size="sm"
            onClick={() => void openProfile(r.id)}
          >
            Profile
          </DimensionalButton>
          {isSuperAdmin ? (
            <>
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => openEditForm(r)}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </DimensionalButton>
              {!r.isPrimary ? (
                <DimensionalButton
                  variant={r.isActive ? 'cream' : 'purple'}
                  size="sm"
                  onClick={() => setStatusTarget(r)}
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  {r.isActive ? 'Deactivate' : 'Activate'}
                </DimensionalButton>
              ) : null}
            </>
          ) : null}
        </div>
      ),
    },
  ];

  if (selectedProfile) {
    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <DimensionalButton
            variant="cream"
            size="sm"
            onClick={() => setSelectedProfile(null)}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All Branches
          </DimensionalButton>

          {isSuperAdmin ? (
            <div className="flex gap-2">
              <DimensionalButton
                variant="cream"
                size="sm"
                onClick={() => openEditForm(selectedProfile)}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Branch
              </DimensionalButton>
              {!selectedProfile.isPrimary ? (
                <DimensionalButton
                  variant={selectedProfile.isActive ? 'cream' : 'purple'}
                  size="sm"
                  onClick={() => setStatusTarget(selectedProfile)}
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  {selectedProfile.isActive ? 'Deactivate' : 'Activate'}
                </DimensionalButton>
              ) : null}
            </div>
          ) : null}
        </div>

        <SurfaceCard elevation="pop">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-extrabold text-[var(--erp-ink)]">
                  {selectedProfile.name}
                </h2>
                <Badge variant="purple">{selectedProfile.code}</Badge>
                {selectedProfile.isPrimary ? (
                  <Badge variant="purple">Primary</Badge>
                ) : null}
                <Badge variant={selectedProfile.isActive ? 'success' : 'coral'}>
                  {selectedProfile.isActive ? 'Active' : 'Inactive'}
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-xs text-[var(--erp-ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[var(--erp-purple)]" />
                  {[
                    selectedProfile.address,
                    selectedProfile.city,
                    selectedProfile.state,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'No address added'}
                </span>
                {selectedProfile.phone ? (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-[var(--erp-purple)]" />
                    {selectedProfile.phone}
                  </span>
                ) : null}
                {selectedProfile.email ? (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-[var(--erp-purple)]" />
                    {selectedProfile.email}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </SurfaceCard>

        <SummaryStatGrid
          items={[
            {
              id: 'b-students',
              label: 'Branch Students',
              value: selectedProfile.stats.studentCount,
              hint: `${selectedProfile.stats.enrolledStudentCount} batch enrollments`,
              icon: Users,
              tone: 'cobalt',
            },
            {
              id: 'b-collection',
              label: 'Fee Collection',
              value: `₹ ${selectedProfile.stats.feeCollectedTotal.toLocaleString('en-IN')}`,
              hint: `Agreed: ₹ ${selectedProfile.stats.feeAgreedTotal.toLocaleString('en-IN')}`,
              icon: IndianRupee,
              tone: 'navy',
            },
            {
              id: 'b-batches',
              label: 'Batches Running',
              value: selectedProfile.stats.activeBatchCount,
              hint: `${selectedProfile.stats.batchCount} total batches`,
              icon: Layers,
              tone: 'white',
            },
            {
              id: 'b-team',
              label: 'Faculty & Staff',
              value:
                selectedProfile.stats.facultyCount +
                selectedProfile.stats.staffCount,
              hint: `${selectedProfile.stats.facultyCount} faculty • ${selectedProfile.stats.staffCount} staff`,
              icon: GraduationCap,
              tone: 'white',
            },
          ]}
        />

        <div className="grid gap-5 lg:grid-cols-2">
          <SurfaceCard elevation="pop">
            <h3 className="mb-3 text-base font-extrabold text-[var(--erp-ink)]">
              Branch Batches ({selectedProfile.batches.length})
            </h3>
            {selectedProfile.batches.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--erp-ink-muted)]">
                No batches created in this branch yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {selectedProfile.batches.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[var(--erp-ink)]">
                        {b.name} ({b.code})
                      </p>
                      <p className="text-[var(--erp-ink-muted)]">
                        {b.course.name} • {b.timingLabel}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge variant="purple">{b.status}</Badge>
                      <p className="mt-1 font-semibold text-[var(--erp-ink-muted)]">
                        {b._count.enrollments} / {b.capacity} seats
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard elevation="pop">
            <h3 className="mb-3 text-base font-extrabold text-[var(--erp-ink)]">
              Assigned Faculty ({selectedProfile.faculty.length}) & Staff (
              {selectedProfile.staff.length})
            </h3>
            {selectedProfile.faculty.length === 0 &&
            selectedProfile.staff.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--erp-ink-muted)]">
                No faculty or staff assigned to this branch yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {selectedProfile.faculty.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[var(--erp-ink)]">
                        {f.user.fullName} ({f.employeeCode})
                      </p>
                      <p className="text-[var(--erp-ink-muted)]">
                        {f.specialization}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <Badge variant="purple">
                        {f.isPrimaryAssignment ? 'Primary' : 'Multi-Branch'}
                      </Badge>
                    </div>
                  </div>
                ))}
                {selectedProfile.staff.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[var(--erp-ink)]">
                        {s.fullName}
                      </p>
                      <p className="text-[var(--erp-ink-muted)]">{s.email}</p>
                    </div>
                    <Badge variant="cream">{s.role.code}</Badge>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>

        <ConfirmDialog
          open={statusTarget !== null}
          tone={statusTarget?.isActive ? 'coral' : 'purple'}
          title={statusTarget?.isActive ? 'Deactivate Branch' : 'Activate Branch'}
          description={`Confirm status change for ${statusTarget?.name ?? ''}.`}
          onCancel={() => setStatusTarget(null)}
          onConfirm={() => void handleToggleStatus()}
        />
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <SectionHeader
        eyebrow="Phase 3 • Institute Network"
        title="Branch Management & Profiles"
        description={
          isSuperAdmin
            ? 'Manage institute branches, activation status, live student counts, and branch-wise fee collections.'
            : 'View live statistics and profile details for your permitted branch.'
        }
        actions={
          isSuperAdmin ? (
            <DimensionalButton
              variant="purple"
              size="sm"
              onClick={openCreateForm}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Branch
            </DimensionalButton>
          ) : (
            <Badge variant="cream">Branch Manager View</Badge>
          )
        }
      />

      <SummaryStatGrid
        items={[
          {
            id: 'total-branches',
            label: 'Visible Branches',
            value: branches.length,
            icon: Building2,
            tone: 'cobalt',
          },
          {
            id: 'active-branches',
            label: 'Active Campuses',
            value: activeCount,
            icon: CheckCircle2,
            tone: 'navy',
          },
          {
            id: 'branch-students',
            label: 'Total Students',
            value: totalStudents,
            icon: Users,
            tone: 'white',
          },
          {
            id: 'branch-collection',
            label: 'Total Collection',
            value: `₹ ${totalCollected.toLocaleString('en-IN')}`,
            icon: IndianRupee,
            tone: 'white',
          },
        ]}
      />

      {error ? (
        <ErrorState
          title="Cannot Load Branches"
          description={error}
          onRetry={() => void loadBranches()}
        />
      ) : null}

      {formOpen && isSuperAdmin ? (
        <SurfaceCard elevation="pop">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
              {editingBranch ? `Edit ${editingBranch.name}` : 'Create New Branch'}
            </h3>
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </DimensionalButton>
          </div>
          <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField id="br-name" label="Branch Name" required>
              <TextInput
                id="br-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Andheri Tech Campus"
              />
            </FormField>
            <FormField id="br-code" label="Branch Code" required>
              <TextInput
                id="br-code"
                value={code}
                disabled={Boolean(editingBranch)}
                onChange={(e) => setCode(e.target.value)}
                placeholder="MUM-02"
              />
            </FormField>
            <FormField id="br-city" label="City">
              <TextInput
                id="br-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Mumbai"
              />
            </FormField>
            <FormField id="br-state" label="State">
              <TextInput
                id="br-state"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="Maharashtra"
              />
            </FormField>
            <FormField id="br-phone" label="Phone">
              <TextInput
                id="br-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91-22-40001122"
              />
            </FormField>
            <FormField id="br-email" label="Branch Email">
              <TextInput
                id="br-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="andheri@institute.edu"
              />
            </FormField>
            <div className="sm:col-span-2 lg:col-span-3">
              <FormField id="br-address" label="Street Address">
                <TextInput
                  id="br-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="3rd Floor, Horizon Tower, SV Road"
                />
              </FormField>
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
              <DimensionalButton
                type="submit"
                variant="purple"
                loading={saving}
              >
                {editingBranch ? 'Save Changes' : 'Create Branch'}
              </DimensionalButton>
            </div>
          </form>
        </SurfaceCard>
      ) : null}

      <DataTable
        rows={branches}
        getRowId={(r) => r.id}
        columns={columns}
        loading={loading || loadingProfile}
        searchPlaceholder="Search branch name, code, or city..."
        searchPredicate={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.code.toLowerCase().includes(q) ||
          (r.city ?? '').toLowerCase().includes(q)
        }
        filters={[
          {
            key: 'status',
            allLabel: 'All Statuses',
            options: [
              { label: 'Active', value: 'ACTIVE' },
              { label: 'Inactive', value: 'INACTIVE' },
            ],
            predicate: (r, v) => (v === 'ACTIVE' ? r.isActive : !r.isActive),
          },
        ]}
        emptyTitle="No Branches Found"
        emptyDescription="Create your first branch to start managing campuses."
      />

      <ConfirmDialog
        open={statusTarget !== null}
        tone={statusTarget?.isActive ? 'coral' : 'purple'}
        title={statusTarget?.isActive ? 'Deactivate Branch' : 'Activate Branch'}
        description={`Confirm status change for ${statusTarget?.name ?? ''} (${statusTarget?.code ?? ''}).`}
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => void handleToggleStatus()}
      />
    </section>
  );
}

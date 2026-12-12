'use client';

import * as React from 'react';
import {
  Building2,
  CheckCircle2,
  Edit3,
  GitBranch,
  GraduationCap,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import {
  Badge,
  DataTable,
  DataTableColumn,
  ErrorState,
  FormField,
  SelectInput,
  SwitchToggle,
  TextareaInput,
  TextInput,
} from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import type { BranchItem } from './BranchesManagementPage';
import { SummaryStatGrid } from './SummaryStatGrid';

export interface FacultyRecord {
  id: string;
  userId: string;
  primaryBranchId: string;
  employeeCode: string;
  specialization: string;
  qualification: string | null;
  experienceYears: number;
  bio: string | null;
  isMultiBranchApproved: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  user: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    status: string;
  };
  primaryBranch: {
    id: string;
    code: string;
    name: string;
    city: string | null;
  };
  branchAssignments: Array<{
    id: string;
    branchId: string;
    isPrimary: boolean;
    isApproved: boolean;
    branch: {
      id: string;
      code: string;
      name: string;
      city: string | null;
    };
  }>;
  _count: { batches: number };
}

interface FacultyDetail extends FacultyRecord {
  batches: Array<{
    id: string;
    code: string;
    name: string;
    timingLabel: string;
    status: string;
    capacity: number;
    branch: { id: string; code: string; name: string };
    course: { id: string; code: string; name: string };
    _count: { enrollments: number };
  }>;
}

interface UserOption {
  id: string;
  fullName: string;
  email: string;
  branchId: string | null;
}

export function FacultyManagementPage() {
  const { apiFetch, session } = useAuth();
  const { pushToast } = useToast();

  const isSuperAdmin = session?.user.roleCode === 'SUPER_ADMIN';

  const [facultyList, setFacultyList] = React.useState<FacultyRecord[]>([]);
  const [branches, setBranches] = React.useState<BranchItem[]>([]);
  const [unlinkedUsers, setUnlinkedUsers] = React.useState<UserOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingFaculty, setEditingFaculty] =
    React.useState<FacultyRecord | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [createMode, setCreateMode] = React.useState<'newUser' | 'existingUser'>(
    'newUser',
  );
  const [existingUserId, setExistingUserId] = React.useState('');
  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [primaryBranchId, setPrimaryBranchId] = React.useState('');
  const [employeeCode, setEmployeeCode] = React.useState('');
  const [specialization, setSpecialization] = React.useState('');
  const [qualification, setQualification] = React.useState('');
  const [experienceYears, setExperienceYears] = React.useState('3');
  const [bio, setBio] = React.useState('');
  const [isMultiBranchApproved, setIsMultiBranchApproved] =
    React.useState(false);
  const [status, setStatus] = React.useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');

  // Faculty detail + branch assignment panel
  const [detail, setDetail] = React.useState<FacultyDetail | null>(null);
  const [assignBranchId, setAssignBranchId] = React.useState('');
  const [assigning, setAssigning] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [facRes, brRes, usrRes] = await Promise.allSettled([
        apiFetch<FacultyRecord[]>('/faculty'),
        apiFetch<BranchItem[]>('/branches'),
        apiFetch<UserOption[]>('/users?roleCode=FACULTY&status=ACTIVE'),
      ]);

      const loadedFaculty =
        facRes.status === 'fulfilled' ? facRes.value : [];
      setFacultyList(loadedFaculty);

      if (brRes.status === 'fulfilled') setBranches(brRes.value);
      if (usrRes.status === 'fulfilled') {
        const linkedIds = new Set(loadedFaculty.map((f) => f.userId));
        setUnlinkedUsers(usrRes.value.filter((u) => !linkedIds.has(u.id)));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load faculty profiles',
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateForm = () => {
    setEditingFaculty(null);
    setCreateMode('newUser');
    setExistingUserId(unlinkedUsers[0]?.id ?? '');
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setPrimaryBranchId(branches[0]?.id ?? session?.branch?.id ?? '');
    setEmployeeCode('');
    setSpecialization('');
    setQualification('');
    setExperienceYears('2');
    setBio('');
    setIsMultiBranchApproved(false);
    setStatus('ACTIVE');
    setFormOpen(true);
  };

  const openEditForm = (fac: FacultyRecord) => {
    setEditingFaculty(fac);
    setPrimaryBranchId(fac.primaryBranchId);
    setEmployeeCode(fac.employeeCode);
    setSpecialization(fac.specialization);
    setQualification(fac.qualification ?? '');
    setExperienceYears(String(fac.experienceYears));
    setBio(fac.bio ?? '');
    setIsMultiBranchApproved(fac.isMultiBranchApproved);
    setStatus(fac.status);
    setFormOpen(true);
  };

  const openDetail = async (facultyId: string) => {
    try {
      const res = await apiFetch<FacultyDetail>(`/faculty/${facultyId}`);
      setDetail(res);
      const assignedIds = new Set(res.branchAssignments.map((a) => a.branchId));
      const available = branches.find(
        (b) => b.isActive && !assignedIds.has(b.id),
      );
      setAssignBranchId(available?.id ?? '');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot load faculty profile',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!specialization.trim() || (!editingFaculty && !employeeCode.trim())) {
      pushToast({
        variant: 'warning',
        title: 'Validation',
        description: 'Employee code and specialization are required.',
      });
      return;
    }

    setSaving(true);
    try {
      if (editingFaculty) {
        await apiFetch(`/faculty/${editingFaculty.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            specialization: specialization.trim(),
            qualification: qualification.trim() || undefined,
            experienceYears: Math.max(
              0,
              Number.parseInt(experienceYears || '0', 10) || 0,
            ),
            bio: bio.trim() || undefined,
            status,
            ...(isSuperAdmin ? { isMultiBranchApproved } : {}),
          }),
        });
        pushToast({ variant: 'success', title: 'Faculty profile updated' });
      } else {
        const body =
          createMode === 'existingUser'
            ? {
                userId: existingUserId,
                primaryBranchId,
                employeeCode: employeeCode.trim().toUpperCase(),
                specialization: specialization.trim(),
                qualification: qualification.trim() || undefined,
                experienceYears: Math.max(
                  0,
                  Number.parseInt(experienceYears || '0', 10) || 0,
                ),
                bio: bio.trim() || undefined,
                ...(isSuperAdmin ? { isMultiBranchApproved } : {}),
              }
            : {
                fullName: fullName.trim(),
                email: email.trim().toLowerCase(),
                phone: phone.trim() || undefined,
                password,
                primaryBranchId,
                employeeCode: employeeCode.trim().toUpperCase(),
                specialization: specialization.trim(),
                qualification: qualification.trim() || undefined,
                experienceYears: Math.max(
                  0,
                  Number.parseInt(experienceYears || '0', 10) || 0,
                ),
                bio: bio.trim() || undefined,
                ...(isSuperAdmin ? { isMultiBranchApproved } : {}),
              };

        await apiFetch('/faculty', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        pushToast({ variant: 'success', title: 'Faculty profile created' });
      }

      setFormOpen(false);
      setEditingFaculty(null);
      await loadAll();
      if (detail && editingFaculty?.id === detail.id) {
        await openDetail(detail.id);
      }
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Faculty save failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAssignBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !assignBranchId) return;
    setAssigning(true);
    try {
      await apiFetch(`/faculty/${detail.id}/branches`, {
        method: 'POST',
        body: JSON.stringify({ branchId: assignBranchId }),
      });
      pushToast({ variant: 'success', title: 'Faculty assigned to branch' });
      await loadAll();
      await openDetail(detail.id);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Branch assignment failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveBranch = async (facultyId: string, branchId: string) => {
    try {
      await apiFetch(`/faculty/${facultyId}/branches/${branchId}`, {
        method: 'DELETE',
      });
      pushToast({ variant: 'warning', title: 'Branch assignment removed' });
      await loadAll();
      await openDetail(facultyId);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot remove branch assignment',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    }
  };

  const activeCount = facultyList.filter((f) => f.status === 'ACTIVE').length;
  const multiBranchCount = facultyList.filter(
    (f) => f.isMultiBranchApproved,
  ).length;
  const totalBatchesAssigned = facultyList.reduce(
    (s, f) => s + f._count.batches,
    0,
  );

  const columns: DataTableColumn<FacultyRecord>[] = [
    {
      key: 'name',
      header: 'Faculty Member',
      sortable: true,
      sortValue: (r) => r.user.fullName,
      cell: (r) => (
        <div>
          <p className="font-bold text-[var(--erp-ink)]">
            {r.user.fullName}{' '}
            <span className="text-xs text-[var(--erp-ink-muted)]">
              ({r.employeeCode})
            </span>
          </p>
          <p className="text-xs text-[var(--erp-ink-muted)]">{r.user.email}</p>
        </div>
      ),
    },
    {
      key: 'specialization',
      header: 'Specialization',
      cell: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-[var(--erp-ink)]">
            {r.specialization}
          </p>
          <p className="text-[var(--erp-ink-muted)]">
            {r.qualification || '—'} • {r.experienceYears} yrs exp
          </p>
        </div>
      ),
    },
    {
      key: 'branches',
      header: 'Branch Scope',
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.branchAssignments.map((a) => (
            <Badge
              key={a.id}
              variant={a.isPrimary ? 'purple' : 'cream'}
            >
              {a.branch.code}
            </Badge>
          ))}
          {r.isMultiBranchApproved ? (
            <Badge variant="success">Multi-Branch</Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: 'batches',
      header: 'Batches',
      cell: (r) => (
        <span className="text-xs font-extrabold">{r._count.batches}</span>
      ),
    },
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
      key: 'actions',
      header: 'Actions',
      cell: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <DimensionalButton
            variant="cream"
            size="sm"
            onClick={() => void openDetail(r.id)}
          >
            Branches & Batches
          </DimensionalButton>
          {isSuperAdmin || r.primaryBranchId === session?.branch?.id ? (
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => openEditForm(r)}
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </DimensionalButton>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <section className="space-y-5">
      <SectionHeader
        eyebrow="Phase 3 • Teaching Team"
        title="Faculty Profiles & Multi-Branch Allocation"
        description="Create faculty profiles, assign faculty to permitted branches and batches, and manage Super Admin cross-branch approvals."
        actions={
          <DimensionalButton variant="purple" size="sm" onClick={openCreateForm}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Faculty Account
          </DimensionalButton>
        }
      />

      <SummaryStatGrid
        items={[
          {
            id: 'f-total',
            label: 'Total Faculty',
            value: facultyList.length,
            icon: GraduationCap,
            tone: 'cobalt',
          },
          {
            id: 'f-active',
            label: 'Active Instructors',
            value: activeCount,
            icon: CheckCircle2,
            tone: 'navy',
          },
          {
            id: 'f-multi',
            label: 'Multi-Branch Approved',
            value: multiBranchCount,
            icon: GitBranch,
            tone: 'white',
          },
          {
            id: 'f-batches',
            label: 'Assigned Batches',
            value: totalBatchesAssigned,
            icon: Layers,
            tone: 'white',
          },
        ]}
      />

      {error ? (
        <ErrorState
          title="Cannot Load Faculty"
          description={error}
          onRetry={() => void loadAll()}
        />
      ) : null}

      {formOpen ? (
        <SurfaceCard elevation="pop">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
              {editingFaculty
                ? `Edit Faculty (${editingFaculty.employeeCode})`
                : 'Create Faculty Profile'}
            </h3>
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </DimensionalButton>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            {!editingFaculty ? (
              <div className="inline-flex rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] p-1">
                <button
                  type="button"
                  onClick={() => setCreateMode('newUser')}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                    createMode === 'newUser'
                      ? 'bg-[var(--erp-purple)] text-white'
                      : 'text-[var(--erp-ink-muted)]'
                  }`}
                >
                  Create New Faculty Account
                </button>
                <button
                  type="button"
                  onClick={() => setCreateMode('existingUser')}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                    createMode === 'existingUser'
                      ? 'bg-[var(--erp-purple)] text-white'
                      : 'text-[var(--erp-ink-muted)]'
                  }`}
                >
                  Link Existing FACULTY User ({unlinkedUsers.length})
                </button>
              </div>
            ) : null}

            {!editingFaculty && createMode === 'existingUser' ? (
              <FormField id="fac-existing-user" label="Select FACULTY User" required>
                <SelectInput
                  id="fac-existing-user"
                  value={existingUserId}
                  onChange={(e) => setExistingUserId(e.target.value)}
                >
                  {unlinkedUsers.length === 0 ? (
                    <option value="">No unlinked FACULTY users available</option>
                  ) : (
                    unlinkedUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.email})
                      </option>
                    ))
                  )}
                </SelectInput>
              </FormField>
            ) : !editingFaculty ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField id="fac-name" label="Full Name" required>
                  <TextInput
                    id="fac-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Prof. Ananya Deshmukh"
                  />
                </FormField>
                <FormField id="fac-email" label="Email Address" required>
                  <TextInput
                    id="fac-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ananya@institute.edu"
                  />
                </FormField>
                <FormField id="fac-phone" label="Phone">
                  <TextInput
                    id="fac-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91-9820012345"
                  />
                </FormField>
                <FormField id="fac-pass" label="Password (min 8)" required>
                  <TextInput
                    id="fac-pass"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </FormField>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField id="fac-emp" label="Employee Code" required>
                <TextInput
                  id="fac-emp"
                  value={employeeCode}
                  disabled={Boolean(editingFaculty)}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  placeholder="FAC-001"
                />
              </FormField>
              <FormField id="fac-branch" label="Primary Branch" required>
                <SelectInput
                  id="fac-branch"
                  value={primaryBranchId}
                  disabled={Boolean(editingFaculty) || !isSuperAdmin}
                  onChange={(e) => setPrimaryBranchId(e.target.value)}
                >
                  {branches.map((br) => (
                    <option key={br.id} value={br.id}>
                      {br.name} ({br.code})
                    </option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField id="fac-spec" label="Specialization" required>
                <TextInput
                  id="fac-spec"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="Python, Web Dev & Tally Prime"
                />
              </FormField>
              <FormField id="fac-qual" label="Qualification">
                <TextInput
                  id="fac-qual"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="M.Tech / MCA"
                />
              </FormField>
              <FormField id="fac-exp" label="Experience (Years)">
                <TextInput
                  id="fac-exp"
                  type="number"
                  min={0}
                  max={60}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                />
              </FormField>
              {editingFaculty ? (
                <FormField id="fac-status" label="Status">
                  <SelectInput
                    id="fac-status"
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as 'ACTIVE' | 'INACTIVE')
                    }
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </SelectInput>
                </FormField>
              ) : null}
            </div>

            <FormField id="fac-bio" label="Faculty Bio / Notes">
              <TextareaInput
                id="fac-bio"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </FormField>

            {isSuperAdmin ? (
              <div className="rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] px-4 py-3">
                <SwitchToggle
                  id="fac-multi-branch"
                  checked={isMultiBranchApproved}
                  onChange={setIsMultiBranchApproved}
                  label="Approve Multi-Branch Teaching (Super Admin Only)"
                  description="Allows assigning this instructor to additional branches beyond their primary campus."
                />
              </div>
            ) : null}

            <div className="flex justify-end">
              <DimensionalButton type="submit" variant="purple" loading={saving}>
                {editingFaculty ? 'Save Changes' : 'Create Faculty Profile'}
              </DimensionalButton>
            </div>
          </form>
        </SurfaceCard>
      ) : null}

      {/* Detail & Branch Assignments Panel */}
      {detail ? (
        <SurfaceCard elevation="pop">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--erp-border-subtle)] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-extrabold text-[var(--erp-ink)]">
                  {detail.user.fullName}
                </h3>
                <Badge variant="purple">{detail.employeeCode}</Badge>
                {detail.isMultiBranchApproved ? (
                  <Badge variant="success">Multi-Branch Approved</Badge>
                ) : (
                  <Badge variant="cream">Single-Branch Only</Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--erp-ink-muted)]">
                {detail.specialization} • Primary Campus:{' '}
                {detail.primaryBranch.name} ({detail.primaryBranch.code})
              </p>
            </div>
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => setDetail(null)}
            >
              Close
            </DimensionalButton>
          </div>

          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            <div>
              <h4 className="mb-2.5 text-sm font-extrabold text-[var(--erp-ink)]">
                Assigned Branches ({detail.branchAssignments.length})
              </h4>
              <div className="space-y-2">
                {detail.branchAssignments.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-[var(--erp-purple)]" />
                      <span className="font-bold text-[var(--erp-ink)]">
                        {a.branch.name} ({a.branch.code})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={a.isPrimary ? 'purple' : 'cream'}>
                        {a.isPrimary ? 'Primary' : 'Secondary'}
                      </Badge>
                      {isSuperAdmin && !a.isPrimary ? (
                        <button
                          type="button"
                          onClick={() =>
                            void handleRemoveBranch(detail.id, a.branchId)
                          }
                          aria-label="Remove branch assignment"
                          className="rounded-lg p-1.5 text-[var(--erp-danger)] hover:bg-[var(--erp-danger-soft)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              {isSuperAdmin ? (
                <form
                  onSubmit={handleAssignBranch}
                  className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] p-3"
                >
                  <div className="min-w-[180px] flex-1">
                    <FormField
                      id="fac-assign-branch"
                      label="Assign Secondary Branch"
                      hint={
                        detail.isMultiBranchApproved
                          ? undefined
                          : 'Enable Multi-Branch approval in Edit before assigning secondary branches.'
                      }
                    >
                      <SelectInput
                        id="fac-assign-branch"
                        value={assignBranchId}
                        disabled={!detail.isMultiBranchApproved}
                        onChange={(e) => setAssignBranchId(e.target.value)}
                      >
                        {branches
                          .filter(
                            (b) =>
                              b.isActive &&
                              !detail.branchAssignments.some(
                                (a) => a.branchId === b.id,
                              ),
                          )
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.code})
                            </option>
                          ))}
                      </SelectInput>
                    </FormField>
                  </div>
                  <DimensionalButton
                    type="submit"
                    variant="purple"
                    size="sm"
                    loading={assigning}
                    disabled={!detail.isMultiBranchApproved || !assignBranchId}
                  >
                    Assign Branch
                  </DimensionalButton>
                </form>
              ) : null}
            </div>

            <div>
              <h4 className="mb-2.5 text-sm font-extrabold text-[var(--erp-ink)]">
                Assigned Batches ({detail.batches.length})
              </h4>
              {detail.batches.length === 0 ? (
                <p className="py-4 text-xs text-[var(--erp-ink-muted)]">
                  No batches assigned to this instructor yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {detail.batches.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[var(--erp-ink)]">
                          {b.name} ({b.code})
                        </p>
                        <p className="text-[var(--erp-ink-muted)]">
                          {b.course.name} • {b.branch.name} • {b.timingLabel}
                        </p>
                      </div>
                      <Badge variant="purple">
                        {b._count.enrollments} / {b.capacity}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </SurfaceCard>
      ) : null}

      <DataTable
        rows={facultyList}
        getRowId={(r) => r.id}
        columns={columns}
        loading={loading}
        searchPlaceholder="Search faculty name, employee code, or specialization..."
        searchPredicate={(r, q) =>
          r.user.fullName.toLowerCase().includes(q) ||
          r.employeeCode.toLowerCase().includes(q) ||
          r.specialization.toLowerCase().includes(q)
        }
        filters={[
          {
            key: 'status',
            allLabel: 'All Statuses',
            options: [
              { label: 'Active', value: 'ACTIVE' },
              { label: 'Inactive', value: 'INACTIVE' },
            ],
            predicate: (r, v) => r.status === v,
          },
          {
            key: 'multi',
            allLabel: 'All Faculty Scope',
            options: [
              { label: 'Multi-Branch Approved', value: 'MULTI' },
              { label: 'Single-Branch', value: 'SINGLE' },
            ],
            predicate: (r, v) =>
              v === 'MULTI'
                ? r.isMultiBranchApproved
                : !r.isMultiBranchApproved,
          },
        ]}
        emptyTitle="No Faculty Profiles Found"
        emptyDescription="Add a faculty profile to assign instructors across branches and batches."
      />
    </section>
  );
}

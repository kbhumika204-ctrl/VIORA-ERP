'use client';

import * as React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  IndianRupee,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { SectionHeader } from '@/components/layout/SectionHeader';
import { SurfaceCard } from '@/components/layout/SurfaceCard';
import {
  Badge,
  DataTable,
  DataTableColumn,
  EmptyState,
  ErrorState,
  FormField,
  SelectInput,
  TextareaInput,
  TextInput,
} from '@/components/ui';
import { hasPermission } from '@/lib/utils';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { SummaryStatGrid } from './SummaryStatGrid';

export interface SyllabusModuleItem {
  title: string;
  hours: number;
  topics: string[];
}

export interface CourseItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  durationLabel: string;
  durationHours: number;
  syllabus: SyllabusModuleItem[];
  defaultFee: number;
  registrationFee: number;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  batchCount?: number;
  enrolledCount?: number;
}

export interface CoursesManagementPageProps {
  onOpenCourseBatches?: (courseId: string) => void;
}

export function CoursesManagementPage({
  onOpenCourseBatches,
}: CoursesManagementPageProps) {
  const { apiFetch, session } = useAuth();
  const { pushToast } = useToast();

  const isSuperAdmin = hasPermission(
    session?.user.permissions,
    'courses:write',
  );

  const [courses, setCourses] = React.useState<CourseItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [viewMode, setViewMode] = React.useState<'cards' | 'table'>('cards');
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('ALL');

  const [inspectCourse, setInspectCourse] = React.useState<CourseItem | null>(
    null,
  );
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingCourse, setEditingCourse] = React.useState<CourseItem | null>(
    null,
  );
  const [saving, setSaving] = React.useState(false);

  // Form state
  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [durationLabel, setDurationLabel] = React.useState('');
  const [durationHours, setDurationHours] = React.useState('120');
  const [defaultFee, setDefaultFee] = React.useState('12000');
  const [registrationFee, setRegistrationFee] = React.useState('500');
  const [status, setStatus] = React.useState<'ACTIVE' | 'INACTIVE' | 'ARCHIVED'>(
    'ACTIVE',
  );
  const [syllabusModules, setSyllabusModules] = React.useState<
    Array<{ title: string; hours: string; topicsText: string }>
  >([{ title: 'Module 1: Core Foundations', hours: '24', topicsText: '' }]);

  const loadCourses = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<CourseItem[]>('/academics/courses');
      setCourses(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load courses');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  React.useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const openCreateForm = () => {
    setEditingCourse(null);
    setCode('');
    setName('');
    setDescription('');
    setDurationLabel('6 Months');
    setDurationHours('180');
    setDefaultFee('15000');
    setRegistrationFee('1000');
    setStatus('ACTIVE');
    setSyllabusModules([
      {
        title: 'Module 1: Core Foundations',
        hours: '30',
        topicsText: 'Fundamentals, Practical Lab',
      },
    ]);
    setFormOpen(true);
  };

  const openEditForm = (course: CourseItem) => {
    setEditingCourse(course);
    setCode(course.code);
    setName(course.name);
    setDescription(course.description ?? '');
    setDurationLabel(course.durationLabel);
    setDurationHours(String(course.durationHours ?? 0));
    setDefaultFee(String(course.defaultFee));
    setRegistrationFee(String(course.registrationFee));
    setStatus(course.status);
    setSyllabusModules(
      Array.isArray(course.syllabus) && course.syllabus.length > 0
        ? course.syllabus.map((m) => ({
            title: m.title,
            hours: String(m.hours ?? 0),
            topicsText: (m.topics ?? []).join(', '),
          }))
        : [{ title: 'Module 1: Core Syllabus', hours: '20', topicsText: '' }],
    );
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || (!editingCourse && !code.trim()) || !durationLabel.trim()) {
      pushToast({
        variant: 'warning',
        title: 'Validation',
        description: 'Course code, name, and duration are required.',
      });
      return;
    }

    const parsedSyllabus: SyllabusModuleItem[] = syllabusModules
      .filter((m) => m.title.trim())
      .map((m) => ({
        title: m.title.trim(),
        hours: Math.max(0, Number.parseInt(m.hours || '0', 10) || 0),
        topics: m.topicsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      }));

    setSaving(true);
    try {
      const payload = {
        ...(editingCourse ? {} : { code: code.trim().toUpperCase() }),
        name: name.trim(),
        description: description.trim() || undefined,
        durationLabel: durationLabel.trim(),
        durationHours: Math.max(0, Number.parseInt(durationHours || '0', 10) || 0),
        defaultFee: Math.max(0, Number(defaultFee || 0)),
        registrationFee: Math.max(0, Number(registrationFee || 0)),
        status,
        syllabus: parsedSyllabus,
      };

      if (editingCourse) {
        await apiFetch(`/academics/courses/${editingCourse.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        pushToast({ variant: 'success', title: 'Course updated' });
      } else {
        await apiFetch('/academics/courses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast({ variant: 'success', title: 'Course created' });
      }

      setFormOpen(false);
      setEditingCourse(null);
      await loadCourses();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Course save failed',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setSaving(false);
    }
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [courses, search, statusFilter]);

  const activeCourses = courses.filter((c) => c.status === 'ACTIVE');
  const totalBatches = courses.reduce((s, c) => s + (c.batchCount ?? 0), 0);
  const avgFee =
    courses.length > 0
      ? Math.round(
          courses.reduce((s, c) => s + Number(c.defaultFee), 0) / courses.length,
        )
      : 0;

  const columns: DataTableColumn<CourseItem>[] = [
    {
      key: 'name',
      header: 'Course',
      sortable: true,
      sortValue: (r) => r.name,
      cell: (r) => (
        <div>
          <p className="font-bold text-[var(--erp-ink)]">{r.name}</p>
          <p className="line-clamp-1 text-xs text-[var(--erp-ink-muted)]">
            {r.description || 'No description'}
          </p>
        </div>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      cell: (r) => <Badge variant="purple">{r.code}</Badge>,
    },
    {
      key: 'duration',
      header: 'Duration',
      cell: (r) => (
        <span className="text-xs font-semibold">
          {r.durationLabel} ({r.durationHours}h)
        </span>
      ),
    },
    {
      key: 'fee',
      header: 'Fee Structure',
      sortable: true,
      sortValue: (r) => r.defaultFee,
      cell: (r) => (
        <div className="text-xs">
          <p className="font-extrabold text-[var(--erp-ink)]">
            ₹ {r.defaultFee.toLocaleString('en-IN')}
          </p>
          <p className="text-[var(--erp-ink-muted)]">
            Reg: ₹ {r.registrationFee.toLocaleString('en-IN')}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge
          variant={
            r.status === 'ACTIVE'
              ? 'success'
              : r.status === 'INACTIVE'
                ? 'coral'
                : 'cream'
          }
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (r) => (
        <div className="flex flex-wrap gap-1.5">
          {onOpenCourseBatches ? (
            <DimensionalButton
              variant="purple"
              size="sm"
              onClick={() => onOpenCourseBatches(r.id)}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Batches & Enroll ({r.batchCount ?? 0})
            </DimensionalButton>
          ) : null}
          <DimensionalButton
            variant="cream"
            size="sm"
            onClick={() => setInspectCourse(r)}
          >
            Syllabus
          </DimensionalButton>
          {isSuperAdmin ? (
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => openEditForm(r)}
            >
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
        eyebrow="Phase 3 • Academic Catalog"
        title="Course & Global Fee Master"
        description={
          isSuperAdmin
            ? 'Define institute-wide courses, duration, syllabus modules, and standard global fee structures.'
            : 'Browse institute courses, syllabus outlines, and standardized fee structures (read-only for non-Super Admin roles).'
        }
        actions={
          isSuperAdmin ? (
            <DimensionalButton variant="purple" size="sm" onClick={openCreateForm}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Course
            </DimensionalButton>
          ) : (
            <Badge variant="cream">Global Catalog (Super Admin Managed)</Badge>
          )
        }
      />

      <SummaryStatGrid
        items={[
          {
            id: 'c-total',
            label: 'Total Courses',
            value: courses.length,
            icon: BookOpen,
            tone: 'cobalt',
          },
          {
            id: 'c-active',
            label: 'Active Courses',
            value: activeCourses.length,
            icon: CheckCircle2,
            tone: 'navy',
          },
          {
            id: 'c-fee',
            label: 'Avg Course Fee',
            value: `₹ ${avgFee.toLocaleString('en-IN')}`,
            icon: IndianRupee,
            tone: 'white',
          },
          {
            id: 'c-batches',
            label: 'Linked Batches',
            value: totalBatches,
            icon: Layers,
            tone: 'white',
          },
        ]}
      />

      {error ? (
        <ErrorState
          title="Cannot Load Courses"
          description={error}
          onRetry={() => void loadCourses()}
        />
      ) : null}

      {formOpen && isSuperAdmin ? (
        <SurfaceCard elevation="pop">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-extrabold text-[var(--erp-ink)]">
              {editingCourse
                ? `Edit Course (${editingCourse.code})`
                : 'Create Global Course'}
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField id="course-code" label="Course Code" required>
                <TextInput
                  id="course-code"
                  value={code}
                  disabled={Boolean(editingCourse)}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="ADCA-2026"
                />
              </FormField>
              <FormField id="course-name" label="Course Title" required>
                <TextInput
                  id="course-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Advanced Diploma in Computer Applications"
                />
              </FormField>
              <FormField id="course-status" label="Status">
                <SelectInput
                  id="course-status"
                  value={status}
                  onChange={(e) =>
                    setStatus(
                      e.target.value as 'ACTIVE' | 'INACTIVE' | 'ARCHIVED',
                    )
                  }
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </SelectInput>
              </FormField>
              <FormField id="course-duration" label="Duration Label" required>
                <TextInput
                  id="course-duration"
                  value={durationLabel}
                  onChange={(e) => setDurationLabel(e.target.value)}
                  placeholder="6 Months"
                />
              </FormField>
              <FormField id="course-hours" label="Total Hours">
                <TextInput
                  id="course-hours"
                  type="number"
                  min={0}
                  value={durationHours}
                  onChange={(e) => setDurationHours(e.target.value)}
                />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField id="course-fee" label="Default Fee (₹)" required>
                  <TextInput
                    id="course-fee"
                    type="number"
                    min={0}
                    step="0.01"
                    value={defaultFee}
                    onChange={(e) => setDefaultFee(e.target.value)}
                  />
                </FormField>
                <FormField id="course-reg-fee" label="Reg. Fee (₹)">
                  <TextInput
                    id="course-reg-fee"
                    type="number"
                    min={0}
                    step="0.01"
                    value={registrationFee}
                    onChange={(e) => setRegistrationFee(e.target.value)}
                  />
                </FormField>
              </div>
            </div>

            <FormField id="course-desc" label="Course Description">
              <TextareaInput
                id="course-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Comprehensive practical training covering office automation, accounting, web technologies..."
              />
            </FormField>

            {/* Syllabus Builder */}
            <div className="space-y-2.5 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold tracking-wide text-[var(--erp-ink)] uppercase">
                  Course Syllabus Modules
                </p>
                <DimensionalButton
                  type="button"
                  variant="cream"
                  size="sm"
                  onClick={() =>
                    setSyllabusModules((prev) => [
                      ...prev,
                      {
                        title: `Module ${prev.length + 1}`,
                        hours: '20',
                        topicsText: '',
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Module
                </DimensionalButton>
              </div>

              {syllabusModules.map((mod, idx) => (
                <div
                  key={idx}
                  className="grid items-end gap-2.5 rounded-xl bg-[var(--erp-surface-solid)] p-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4">
                    <FormField
                      id={`syl-title-${idx}`}
                      label="Module Title"
                    >
                      <TextInput
                        id={`syl-title-${idx}`}
                        value={mod.title}
                        onChange={(e) =>
                          setSyllabusModules((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, title: e.target.value } : m,
                            ),
                          )
                        }
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <FormField id={`syl-hours-${idx}`} label="Hours">
                      <TextInput
                        id={`syl-hours-${idx}`}
                        type="number"
                        min={0}
                        value={mod.hours}
                        onChange={(e) =>
                          setSyllabusModules((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, hours: e.target.value } : m,
                            ),
                          )
                        }
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-5">
                    <FormField
                      id={`syl-topics-${idx}`}
                      label="Topics (comma separated)"
                    >
                      <TextInput
                        id={`syl-topics-${idx}`}
                        value={mod.topicsText}
                        onChange={(e) =>
                          setSyllabusModules((prev) =>
                            prev.map((m, i) =>
                              i === idx
                                ? { ...m, topicsText: e.target.value }
                                : m,
                            ),
                          )
                        }
                        placeholder="HTML5, CSS3, Responsive Grids"
                      />
                    </FormField>
                  </div>
                  <div className="flex justify-end sm:col-span-1">
                    {syllabusModules.length > 1 ? (
                      <button
                        type="button"
                        aria-label="Remove module"
                        onClick={() =>
                          setSyllabusModules((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="rounded-xl p-2.5 text-[var(--erp-danger)] hover:bg-[var(--erp-danger-soft)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <DimensionalButton type="submit" variant="purple" loading={saving}>
                {editingCourse ? 'Save Course Changes' : 'Create Course'}
              </DimensionalButton>
            </div>
          </form>
        </SurfaceCard>
      ) : null}

      {inspectCourse ? (
        <SurfaceCard elevation="pop">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--erp-border-subtle)] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-extrabold text-[var(--erp-ink)]">
                  {inspectCourse.name}
                </h3>
                <Badge variant="purple">{inspectCourse.code}</Badge>
              </div>
              <p className="mt-1 text-xs text-[var(--erp-ink-muted)]">
                Duration: {inspectCourse.durationLabel} ({inspectCourse.durationHours} hrs) • Tuition Fee: ₹{' '}
                {inspectCourse.defaultFee.toLocaleString('en-IN')} • Registration: ₹{' '}
                {inspectCourse.registrationFee.toLocaleString('en-IN')}
              </p>
            </div>
            <DimensionalButton
              variant="cream"
              size="sm"
              onClick={() => setInspectCourse(null)}
            >
              Close Syllabus
            </DimensionalButton>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(inspectCourse.syllabus ?? []).length === 0 ? (
              <p className="text-xs text-[var(--erp-ink-muted)]">
                No syllabus modules added for this course yet.
              </p>
            ) : (
              inspectCourse.syllabus.map((mod, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--erp-ink)]">
                      {mod.title}
                    </p>
                    <Badge variant="cream">{mod.hours} hrs</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(mod.topics ?? []).map((topic, tIdx) => (
                      <Badge key={tIdx} variant="purple">
                        {topic}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
      ) : null}

      {/* Filter Toolbar */}
      <SurfaceCard elevation="pop" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--erp-ink-muted)]"
              aria-hidden="true"
            />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses by title, code, or keyword..."
              className="pl-10"
            />
          </div>
          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-40"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="ARCHIVED">Archived</option>
          </SelectInput>
        </div>

        <div className="inline-flex rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] p-1">
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
              viewMode === 'cards'
                ? 'bg-[var(--erp-purple)] text-white'
                : 'text-[var(--erp-ink-muted)]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
              viewMode === 'table'
                ? 'bg-[var(--erp-purple)] text-white'
                : 'text-[var(--erp-ink-muted)]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </SurfaceCard>

      {viewMode === 'table' ? (
        <DataTable
          rows={filtered}
          getRowId={(r) => r.id}
          columns={columns}
          loading={loading}
          emptyTitle="No Courses Found"
          emptyDescription="Create an institute course to define syllabus and global fees."
        />
      ) : filtered.length === 0 ? (
        <SurfaceCard elevation="pop">
          <EmptyState
            title="No Courses Created Yet"
            description={
              isSuperAdmin
                ? 'Create your first global computer institute course with syllabus modules and standard fee structure.'
                : 'No active courses published by Super Admin yet.'
            }
            actionLabel={isSuperAdmin ? 'Create Course' : undefined}
            onAction={isSuperAdmin ? openCreateForm : undefined}
          />
        </SurfaceCard>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((course) => (
            <SurfaceCard
              key={course.id}
              elevation="pop"
              className="flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Badge variant="purple">{course.code}</Badge>
                  <Badge
                    variant={
                      course.status === 'ACTIVE'
                        ? 'success'
                        : course.status === 'INACTIVE'
                          ? 'coral'
                          : 'cream'
                    }
                  >
                    {course.status}
                  </Badge>
                </div>

                <h3 className="mt-3 text-lg font-extrabold text-[var(--erp-ink)]">
                  {course.name}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--erp-ink-muted)]">
                  {course.description || 'No description provided.'}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] p-3 text-xs">
                  <div>
                    <p className="text-[10px] font-bold tracking-wide text-[var(--erp-ink-muted)] uppercase">
                      Global Tuition Fee
                    </p>
                    <p className="mt-0.5 text-base font-extrabold text-[var(--erp-ink)]">
                      ₹ {course.defaultFee.toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] text-[var(--erp-ink-muted)]">
                      Reg: ₹ {course.registrationFee.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold tracking-wide text-[var(--erp-ink-muted)] uppercase">
                      Duration & Syllabus
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-bold text-[var(--erp-ink)]">
                      <Clock className="h-3.5 w-3.5 text-[var(--erp-purple)]" />
                      {course.durationLabel}
                    </p>
                    <p className="text-[11px] text-[var(--erp-ink-muted)]">
                      {(course.syllabus ?? []).length} modules •{' '}
                      {course.batchCount ?? 0} batches
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  <DimensionalButton
                    variant="cream"
                    size="sm"
                    onClick={() => setInspectCourse(course)}
                  >
                    Syllabus
                  </DimensionalButton>
                  {onOpenCourseBatches ? (
                    <DimensionalButton
                      variant="purple"
                      size="sm"
                      onClick={() => onOpenCourseBatches(course.id)}
                    >
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      Batches & Enroll ({course.batchCount ?? 0})
                    </DimensionalButton>
                  ) : null}
                </div>
                {isSuperAdmin ? (
                  <DimensionalButton
                    variant="cream"
                    size="sm"
                    onClick={() => openEditForm(course)}
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </DimensionalButton>
                ) : null}
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}
    </section>
  );
}

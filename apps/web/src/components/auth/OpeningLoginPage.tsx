'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  ClayBooksPencilCup,
  ClayBooksWithGradCap,
  ClayGradCapIcon,
  TopRightWaveBackdrop,
} from '@/components/icons3d/ClayIllustrations';
import { DimensionalButton } from '@/components/layout/DimensionalButton';
import { FormField, TextInput } from '@/components/ui/FormControls';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useErpTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { cn } from '@/lib/utils';

export interface OpeningLoginPageProps {
  onAuthenticated?: () => void;
}

export function OpeningLoginPage({ onAuthenticated }: OpeningLoginPageProps) {
  const { login, signup, bootstrapInstitute } = useAuth();
  const { locale, toggleLocale } = useI18n();
  const { theme, toggleTheme } = useErpTheme();
  const { pushToast } = useToast();

  const [mode, setMode] = React.useState<'login' | 'signup' | 'register'>(
    'login',
  );
  const [portalRole, setPortalRole] = React.useState<
    'STAFF' | 'FACULTY' | 'STUDENT'
  >('STAFF');
  const [submitting, setSubmitting] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Login state
  const [tenantSlug, setTenantSlug] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');

  // Student self-signup state
  const [signupSlug, setSignupSlug] = React.useState('');
  const [signupBranchCode, setSignupBranchCode] = React.useState('');
  const [signupFullName, setSignupFullName] = React.useState('');
  const [signupEmail, setSignupEmail] = React.useState('');
  const [signupPhone, setSignupPhone] = React.useState('');
  const [signupPassword, setSignupPassword] = React.useState('');

  // Institute registration (bootstrap) state
  const [tenantName, setTenantName] = React.useState('');
  const [regSlug, setRegSlug] = React.useState('');
  const [branchName, setBranchName] = React.useState('Main Branch');
  const [branchCode, setBranchCode] = React.useState('MAIN-01');
  const [branchCity, setBranchCity] = React.useState('');
  const [adminFullName, setAdminFullName] = React.useState('');
  const [adminEmail, setAdminEmail] = React.useState('');
  const [adminPassword, setAdminPassword] = React.useState('');

  const isHi = locale === 'hi';

  const handleSlugAuto = (val: string) => {
    setTenantName(val);
    const slug = val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    setRegSlug(slug);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!tenantSlug.trim() || !email.trim() || password.length < 8) {
      setFormError(
        isHi
          ? 'कृपया संस्थान स्लग, ईमेल और कम से कम 8 अक्षरों का पासवर्ड दर्ज करें।'
          : 'Enter institute slug, valid email, and password (min 8 chars).',
      );
      return;
    }

    setSubmitting(true);
    try {
      await login({
        tenantSlug: tenantSlug.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password,
      });
      pushToast({
        variant: 'success',
        title: isHi ? 'सफलतापूर्वक लॉग इन' : 'Welcome Back!',
        description: isHi
          ? 'आपका डैशबोर्ड तैयार है।'
          : 'Authenticated with Computer Institute ERP.',
      });
      onAuthenticated?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setFormError(message);
      pushToast({ variant: 'error', title: 'Sign In Error', description: message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (
      !signupSlug.trim() ||
      !signupFullName.trim() ||
      !signupEmail.trim() ||
      signupPassword.length < 8
    ) {
      setFormError(
        isHi
          ? 'कृपया संस्थान स्लग, पूरा नाम, ईमेल और कम से कम 8 अक्षरों का पासवर्ड दर्ज करें।'
          : 'Enter institute slug, full name, email, and password (min 8 chars).',
      );
      return;
    }

    setSubmitting(true);
    try {
      await signup({
        tenantSlug: signupSlug.trim().toLowerCase(),
        branchCode: signupBranchCode.trim().toUpperCase() || undefined,
        fullName: signupFullName.trim(),
        email: signupEmail.trim().toLowerCase(),
        phone: signupPhone.trim() || undefined,
        password: signupPassword,
      });
      pushToast({
        variant: 'success',
        title: isHi ? 'खाता बन गया!' : 'Account Created!',
        description: isHi
          ? 'आपका छात्र पोर्टल तैयार है।'
          : 'Your Student Portal account is active.',
      });
      onAuthenticated?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign up failed';
      setFormError(message);
      pushToast({
        variant: 'error',
        title: 'Sign Up Error',
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (
      !tenantName.trim() ||
      !regSlug.trim() ||
      !branchName.trim() ||
      !branchCode.trim() ||
      !adminFullName.trim() ||
      !adminEmail.trim() ||
      adminPassword.length < 8
    ) {
      setFormError(
        isHi
          ? 'कृपया सभी आवश्यक फ़ील्ड भरें (पासवर्ड कम से कम 8 अक्षर)।'
          : 'Please complete all required fields (password min 8 characters).',
      );
      return;
    }

    setSubmitting(true);
    try {
      await bootstrapInstitute({
        tenantName: tenantName.trim(),
        tenantSlug: regSlug.trim().toLowerCase(),
        primaryBranchName: branchName.trim(),
        primaryBranchCode: branchCode.trim().toUpperCase(),
        primaryBranchCity: branchCity.trim() || undefined,
        adminFullName: adminFullName.trim(),
        adminEmail: adminEmail.trim().toLowerCase(),
        adminPassword,
      });
      pushToast({
        variant: 'success',
        title: isHi ? 'संस्थान पंजीकृत हुआ!' : 'Institute Created!',
        description: isHi
          ? 'मुख्य शाखा और 6 भूमिकाएँ सफलतापूर्वक बनाई गईं।'
          : 'Primary branch and 6 RBAC roles initialized in Supabase.',
      });
      onAuthenticated?.();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Institute registration failed';
      setFormError(message);
      pushToast({
        variant: 'error',
        title: 'Registration Error',
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden px-4 py-6 sm:px-8 sm:py-10">
      <TopRightWaveBackdrop />

      {/* Top utility controls */}
      <header className="relative z-10 mx-auto mb-6 flex max-w-6xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ClayGradCapIcon className="h-10 w-10" />
          <div>
            <p className="text-base font-extrabold tracking-tight text-[var(--erp-purple-deep)] dark:text-[var(--erp-ink)]">
              Computer Institute ERP
            </p>
            <p className="text-xs font-semibold text-[var(--erp-ink-muted)]">
              Manage • Grow • Succeed
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/faqs"
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-3.5 text-xs font-bold text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] hover:text-[var(--erp-purple)]"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[var(--erp-purple)]" aria-hidden="true" />
            <span>{isHi ? 'सहायता' : 'FAQs'}</span>
          </Link>
          <button
            type="button"
            onClick={toggleLocale}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] px-3.5 text-xs font-bold text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] hover:text-[var(--erp-purple)]"
          >
            <Globe className="h-3.5 w-3.5 text-[var(--erp-purple)]" aria-hidden="true" />
            <span>{locale === 'en' ? 'EN' : 'हिं'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Switch theme"
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-solid)] text-[var(--erp-ink)] shadow-[var(--erp-shadow-btn-cream)] hover:text-[var(--erp-purple)]"
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4 text-[var(--erp-purple)]" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Main 3D Split Opening Card */}
      <main className="relative z-10 mx-auto grid max-w-6xl items-stretch gap-6 lg:grid-cols-12">
        {/* Left Royal Purple 3D Showcase Panel */}
        <div className="erp-sidebar-3d relative flex flex-col justify-between overflow-hidden rounded-[2rem] p-8 text-white lg:col-span-5">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold tracking-wide text-[var(--gold2)] backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {isHi ? 'सुरक्षित मल्टी-ब्रांच प्लेटफ़ॉर्म' : 'Multi-Branch Cloud ERP'}
            </span>

            <h1 className="text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">
              {isHi
                ? 'आज सीखें...\nकल नेतृत्व करें...'
                : 'Learn Today...\nLead Tomorrow...'}
            </h1>

            <p className="max-w-sm text-sm leading-relaxed text-white/85">
              {isHi
                ? 'प्रवेश, शुल्क संग्रह, उपस्थिति, पाठ्यक्रम और प्रमाणपत्रों को एक ही 3D कार्यक्षेत्र में प्रबंधित करें।'
                : 'Manage admissions, fee collections, attendance, batches, faculty, and branches in one unified 3D workspace.'}
            </p>
          </div>

          <div className="mt-8 flex flex-col items-center gap-3">
            <ClayBooksWithGradCap className="h-36 w-52 drop-shadow-2xl" />
            <div className="flex w-full items-center justify-between rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm">
              <div className="text-xs">
                <p className="font-bold text-white">PostgreSQL RLS Secured</p>
                <p className="text-white/75">Tenant & Branch Isolated</p>
              </div>
              <ClayBooksPencilCup className="h-12 w-18" />
            </div>
          </div>
        </div>

        {/* Right Warm Cream 3D Auth Card */}
        <div className="erp-glass-card flex flex-col justify-center p-6 sm:p-10 lg:col-span-7">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[var(--erp-purple-deep)] dark:text-[var(--erp-ink)] sm:text-3xl">
                {mode === 'login'
                  ? isHi
                    ? 'स्वागत है!'
                    : 'Welcome Back!'
                  : mode === 'signup'
                    ? isHi
                      ? 'नया छात्र खाता बनाएँ'
                      : 'Create Student Account'
                    : isHi
                      ? 'नया संस्थान शुरू करें'
                      : 'Create Your Institute'}
              </h2>
              <p className="mt-1 text-sm text-[var(--erp-ink-muted)]">
                {mode === 'login'
                  ? isHi
                    ? 'अपने संस्थान खाते में साइन इन करें'
                    : 'Sign in with your institute slug and credentials'
                  : mode === 'signup'
                    ? isHi
                      ? 'अपने संस्थान के लिए छात्र पोर्टल खाता पंजीकृत करें'
                      : 'Sign up with your institute slug to access the Student Portal'
                    : isHi
                      ? 'मुख्य शाखा और सुपर एडमिन खाता बनाएँ'
                      : 'Initialize your tenant, primary branch, and Super Admin account'}
              </p>
            </div>

            {/* 3D Pill Mode Switcher */}
            <div className="inline-flex rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] p-1.5 shadow-inner">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setFormError(null);
                }}
                className={cn(
                  'rounded-xl px-3.5 py-2 text-xs font-bold transition-all',
                  mode === 'login'
                    ? 'bg-gradient-to-b from-[var(--erp-purple-top)] to-[var(--erp-purple)] text-white shadow-[var(--erp-shadow-btn-purple)]'
                    : 'text-[var(--erp-ink-muted)] hover:text-[var(--erp-ink)]',
                )}
              >
                {isHi ? 'साइन इन' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setFormError(null);
                }}
                className={cn(
                  'rounded-xl px-3.5 py-2 text-xs font-bold transition-all',
                  mode === 'signup'
                    ? 'bg-gradient-to-b from-[var(--erp-purple-top)] to-[var(--erp-purple)] text-white shadow-[var(--erp-shadow-btn-purple)]'
                    : 'text-[var(--erp-ink-muted)] hover:text-[var(--erp-ink)]',
                )}
              >
                {isHi ? 'साइन अप' : 'Sign Up'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setFormError(null);
                }}
                className={cn(
                  'rounded-xl px-3.5 py-2 text-xs font-bold transition-all',
                  mode === 'register'
                    ? 'bg-gradient-to-b from-[var(--erp-purple-top)] to-[var(--erp-purple)] text-white shadow-[var(--erp-shadow-btn-purple)]'
                    : 'text-[var(--erp-ink-muted)] hover:text-[var(--erp-ink)]',
                )}
              >
                {isHi ? 'नया संस्थान' : 'New Institute'}
              </button>
            </div>
          </div>

          {formError ? (
            <div
              role="alert"
              className="mb-5 rounded-2xl border border-[var(--erp-danger)]/35 bg-[var(--erp-danger-soft)] px-4 py-3 text-xs font-semibold text-[var(--erp-danger)]"
            >
              {formError}
            </div>
          ) : null}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
              {/* Role Portal Switcher (Admin/Staff, Faculty, Student) */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold tracking-wider text-[var(--erp-ink-muted)] uppercase">
                  {isHi ? 'पोर्टल चुनें' : 'Select Login Portal'}
                </p>
                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--erp-border-subtle)] bg-[var(--erp-surface-recessed)] p-1">
                  {(
                    [
                      ['STAFF', isHi ? 'एडमिन / स्टाफ' : 'Admin / Staff'],
                      ['FACULTY', isHi ? 'शिक्षक (Faculty)' : 'Faculty'],
                      ['STUDENT', isHi ? 'छात्र (Student)' : 'Student'],
                    ] as const
                  ).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setPortalRole(code)}
                      className={cn(
                        'rounded-xl px-2.5 py-2 text-xs font-bold transition-all',
                        portalRole === code
                          ? 'bg-[var(--g800)] text-white shadow-sm'
                          : 'text-[var(--erp-ink-muted)] hover:text-[var(--erp-ink)]',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[var(--erp-ink-muted)]">
                  {portalRole === 'STUDENT'
                    ? isHi
                      ? 'अपने संस्थान द्वारा दिए गए संस्थान स्लग, छात्र ईमेल और पासवर्ड से लॉग इन करें।'
                      : 'Sign in with the Institute Slug, Student Email, and Password provided by your institute.'
                    : portalRole === 'FACULTY'
                      ? isHi
                        ? 'शिक्षक खाते के संस्थान स्लग, ईमेल और पासवर्ड से लॉग इन करें।'
                        : 'Sign in with your assigned Faculty credentials and Institute Slug.'
                      : isHi
                        ? 'सुपर एडमिन, ब्रांच मैनेजर और स्टाफ लॉग इन।'
                        : 'Super Admin, Branch Manager, Counselor & Accountant access.'}
                </p>
              </div>

              <FormField
                id="login-tenant-slug"
                label={isHi ? 'संस्थान स्लग (Slug)' : 'Institute Slug'}
                required
              >
                <div className="relative">
                  <Building2
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--erp-purple)]"
                    aria-hidden="true"
                  />
                  <TextInput
                    id="login-tenant-slug"
                    value={tenantSlug}
                    onChange={(e) => setTenantSlug(e.target.value)}
                    placeholder="e.g. viora-computer-institute"
                    className="pl-10"
                  />
                </div>
              </FormField>

              <FormField
                id="login-email"
                label={
                  portalRole === 'STUDENT'
                    ? isHi
                      ? 'ईमेल या रजिस्ट्रेशन आईडी'
                      : 'Email or Registration ID'
                    : isHi
                      ? 'ईमेल पता'
                      : 'Email Address'
                }
                required
              >
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--erp-purple)]"
                    aria-hidden="true"
                  />
                  <TextInput
                    id="login-email"
                    type={portalRole === 'STUDENT' ? 'text' : 'email'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      portalRole === 'STUDENT'
                        ? 'student@institute.edu or ADM-...'
                        : portalRole === 'FACULTY'
                          ? 'faculty@institute.edu'
                          : 'admin@institute.edu'
                    }
                    className="pl-10"
                  />
                </div>
              </FormField>

              <FormField
                id="login-password"
                label={isHi ? 'पासवर्ड' : 'Password'}
                required
              >
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--erp-purple)]"
                    aria-hidden="true"
                  />
                  <TextInput
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pr-10 pl-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-[var(--erp-ink-muted)] hover:text-[var(--erp-purple)]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </FormField>

              <div className="pt-2">
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  <span>
                    {isHi
                      ? 'डैशबोर्ड खोलें'
                      : portalRole === 'STUDENT'
                        ? 'Sign In to Student Portal'
                        : portalRole === 'FACULTY'
                          ? 'Sign In to Faculty Portal'
                          : 'Sign In to Dashboard'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </DimensionalButton>
              </div>

              <p className="pt-1 text-center text-xs text-[var(--erp-ink-muted)]">
                {isHi ? 'नया छात्र खाता बनाना चाहते हैं?' : "Don't have an account?"}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setFormError(null);
                  }}
                  className="font-bold text-[var(--g700)] underline hover:text-[var(--g900)]"
                >
                  {isHi ? 'साइन अप करें' : 'Sign Up'}
                </button>
              </p>
            </form>
          ) : mode === 'signup' ? (
            <form onSubmit={handleSignupSubmit} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="signup-slug"
                  label={isHi ? 'संस्थान स्लग' : 'Institute Slug'}
                  required
                >
                  <TextInput
                    id="signup-slug"
                    value={signupSlug}
                    onChange={(e) => setSignupSlug(e.target.value)}
                    placeholder="viora-computer-institute"
                  />
                </FormField>

                <FormField
                  id="signup-branch"
                  label={isHi ? 'शाखा कोड (वैकल्पिक)' : 'Branch Code (Optional)'}
                >
                  <TextInput
                    id="signup-branch"
                    value={signupBranchCode}
                    onChange={(e) => setSignupBranchCode(e.target.value)}
                    placeholder="MAIN-01"
                  />
                </FormField>

                <FormField
                  id="signup-name"
                  label={isHi ? 'पूरा नाम' : 'Full Name'}
                  required
                >
                  <TextInput
                    id="signup-name"
                    value={signupFullName}
                    onChange={(e) => setSignupFullName(e.target.value)}
                    placeholder="e.g. Rutuja Patil"
                  />
                </FormField>

                <FormField
                  id="signup-phone"
                  label={isHi ? 'फ़ोन नंबर (वैकल्पिक)' : 'Phone (Optional)'}
                >
                  <TextInput
                    id="signup-phone"
                    value={signupPhone}
                    onChange={(e) => setSignupPhone(e.target.value)}
                    placeholder="+91-9876543210"
                  />
                </FormField>
              </div>

              <FormField
                id="signup-email"
                label={isHi ? 'ईमेल पता' : 'Email Address'}
                required
              >
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--erp-ink-muted)]"
                    aria-hidden="true"
                  />
                  <TextInput
                    id="signup-email"
                    type="email"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    placeholder="student@institute.edu"
                    className="pl-10"
                  />
                </div>
              </FormField>

              <FormField
                id="signup-password"
                label={isHi ? 'पासवर्ड (कम से कम 8 अक्षर)' : 'Password (min 8 chars)'}
                required
              >
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--erp-ink-muted)]"
                    aria-hidden="true"
                  />
                  <TextInput
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pr-10 pl-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-[var(--erp-ink-muted)] hover:text-[var(--erp-purple)]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </FormField>

              <div className="pt-2">
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  <span>
                    {isHi ? 'खाता बनाएँ और साइन इन करें' : 'Create Student Account'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </DimensionalButton>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="reg-tenant-name"
                  label={isHi ? 'संस्थान का नाम' : 'Institute Name'}
                  required
                >
                  <TextInput
                    id="reg-tenant-name"
                    value={tenantName}
                    onChange={(e) => handleSlugAuto(e.target.value)}
                    placeholder="Viora Computer Institute"
                  />
                </FormField>

                <FormField
                  id="reg-tenant-slug"
                  label={isHi ? 'संस्थान स्लग' : 'Institute Slug'}
                  required
                >
                  <TextInput
                    id="reg-tenant-slug"
                    value={regSlug}
                    onChange={(e) => setRegSlug(e.target.value)}
                    placeholder="viora-computer-institute"
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  id="reg-branch-name"
                  label={isHi ? 'मुख्य शाखा नाम' : 'Primary Branch'}
                  required
                >
                  <TextInput
                    id="reg-branch-name"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                  />
                </FormField>

                <FormField
                  id="reg-branch-code"
                  label={isHi ? 'शाखा कोड' : 'Branch Code'}
                  required
                >
                  <TextInput
                    id="reg-branch-code"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                  />
                </FormField>

                <FormField
                  id="reg-branch-city"
                  label={isHi ? 'शहर' : 'City'}
                >
                  <TextInput
                    id="reg-branch-city"
                    value={branchCity}
                    onChange={(e) => setBranchCity(e.target.value)}
                    placeholder="Mumbai"
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="reg-admin-name"
                  label={isHi ? 'एडमिन का पूरा नाम' : 'Admin Full Name'}
                  required
                >
                  <TextInput
                    id="reg-admin-name"
                    value={adminFullName}
                    onChange={(e) => setAdminFullName(e.target.value)}
                    placeholder="Enter owner name"
                  />
                </FormField>

                <FormField
                  id="reg-admin-email"
                  label={isHi ? 'एडमिन ईमेल' : 'Admin Email'}
                  required
                >
                  <TextInput
                    id="reg-admin-email"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@institute.edu"
                  />
                </FormField>
              </div>

              <FormField
                id="reg-admin-password"
                label={isHi ? 'एडमिन पासवर्ड (न्यूनतम 8 अक्षर)' : 'Admin Password (min 8 chars)'}
                required
              >
                <TextInput
                  id="reg-admin-password"
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </FormField>

              <div className="pt-2">
                <DimensionalButton
                  type="submit"
                  variant="purple"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  <span>
                    {isHi ? 'संस्थान बनाएँ और लॉग इन करें' : 'Create Institute & Launch ERP'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </DimensionalButton>
              </div>
            </form>
          )}
        </div>
      </main>

      <footer className="relative z-10 mx-auto mt-6 flex max-w-6xl flex-wrap items-center justify-between gap-3 px-1 text-xs text-[var(--erp-ink-muted)]">
        <p className="font-semibold">
          VIORA Computer Institute ERP — Multi-Branch Admissions, Fees &amp; Academic Operations
        </p>
        <nav aria-label="Footer navigation" className="flex items-center gap-4 font-bold">
          <Link href="/" className="hover:text-[var(--erp-purple)]">
            Home
          </Link>
          <Link href="/login" className="hover:text-[var(--erp-purple)]">
            Portal Sign In
          </Link>
          <Link href="/faqs" className="hover:text-[var(--erp-purple)]">
            FAQs &amp; Help
          </Link>
        </nav>
      </footer>
    </div>
  );
}

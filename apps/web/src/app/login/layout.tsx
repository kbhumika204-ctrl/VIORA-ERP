import type { Metadata } from 'next';
import { buildBreadcrumbJsonLd } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Portal Sign In & Institute Registration',
  description:
    'Sign in to your Computer Institute ERP workspace as Admin, Staff, Faculty, or Student, or register a new multi-branch institute.',
  alternates: {
    canonical: '/login',
  },
};

export default function LoginLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Portal Sign In', path: '/login' },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {children}
    </>
  );
}

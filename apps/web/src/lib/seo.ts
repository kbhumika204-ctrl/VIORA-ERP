const DEFAULT_SITE_URL = 'https://viora-erp-sigma.vercel.app';

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, '');
}

export const SITE_NAME = 'VIORA Computer Institute ERP';
export const SITE_SHORT_NAME = 'VIORA ERP';
export const SITE_DESCRIPTION =
  'Multi-branch Computer Institute ERP platform for admissions, CRM inquiries, integer-paise fee receipts, attendance, batches, faculty, and certificate verification.';

export function buildOrganizationJsonLd(siteUrl = getSiteUrl()) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    alternateName: SITE_SHORT_NAME,
    url: siteUrl,
    logo: `${siteUrl}/icon.svg`,
    description: SITE_DESCRIPTION,
  };
}

export function buildSoftwareApplicationJsonLd(siteUrl = getSiteUrl()) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_NAME,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'Web',
    url: siteUrl,
    description: SITE_DESCRIPTION,
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: siteUrl,
    },
    featureList: [
      'Multi-branch institute isolation and RBAC access control',
      'CRM inquiry tracking and one-click admission conversion',
      'Append-only fee ledger with receipt generation and reversals',
      'Same-day and approval-gated backdated attendance',
      'Student Portal and privacy-safe public certificate verification',
    ],
  };
}

export interface BreadcrumbJsonLdItem {
  name: string;
  path: string;
}

export function buildBreadcrumbJsonLd(
  items: BreadcrumbJsonLdItem[],
  siteUrl = getSiteUrl(),
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${siteUrl}${item.path === '/' ? '' : item.path}`,
    })),
  };
}

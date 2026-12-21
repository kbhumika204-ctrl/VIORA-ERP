import type { Metadata } from 'next';
import { ErpWorkspace } from '@/components/showcase/ErpWorkspace';
import { SITE_DESCRIPTION, SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = {
  title: `${SITE_NAME} — Multi-Branch Institute Management`,
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: '/',
  },
};

export default function HomePage() {
  return <ErpWorkspace />;
}

import type { Metadata } from 'next';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  return {
    title: `Certificate Verification (${code})`,
    description:
      'Privacy-safe public credential verification for issued Computer Institute ERP certificates.',
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default function VerifyCertificateLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}

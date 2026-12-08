'use client';

import { useRouter } from 'next/navigation';
import { OpeningLoginPage } from '@/components/auth/OpeningLoginPage';

export default function LoginRoutePage() {
  const router = useRouter();
  return <OpeningLoginPage onAuthenticated={() => router.push('/')} />;
}

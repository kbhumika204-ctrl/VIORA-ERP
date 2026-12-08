'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { Award, CheckCircle2, ShieldAlert } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api-client';
import type { PublicCertificateVerifyResponse } from '@/components/phase9/types';

export default function PublicCertificateVerifyPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code ?? '';

  const [data, setData] =
    React.useState<PublicCertificateVerifyResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!code) return;
    setLoading(true);
    fetch(`${API_BASE_URL}/certificates/verify/${encodeURIComponent(code)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Certificate record not found');
        }
        return (await res.json()) as PublicCertificateVerifyResponse;
      })
      .then((json) => {
        setData(json);
        setError(null);
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Unable to verify certificate.',
        );
      })
      .finally(() => setLoading(false));
  }, [code]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#fbf8ef] p-6">
      <div className="w-full max-w-xl rounded-3xl border-2 border-[#0f3b2e]/20 bg-white p-8 shadow-xl">
        <div className="flex items-center gap-3 border-b border-[#0f3b2e]/10 pb-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0f3b2e] text-[#f4d77a]">
            <Award className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-[#0f3b2e]">
              Certificate Verification
            </h1>
            <p className="text-xs text-[#4b5d56]">
              Public privacy-safe credential check
            </p>
          </div>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm font-medium text-[#4b5d56]">
            Verifying certificate {code}...
          </p>
        ) : error || !data ? (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-red-600" />
            <p className="mt-2 text-sm font-bold text-red-800">
              {error ?? 'Invalid certificate identifier'}
            </p>
            <p className="mt-1 text-xs text-red-600">
              Checked reference: {code}
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <div
              className={`flex items-center gap-3 rounded-2xl p-4 ${
                data.valid
                  ? 'border border-[#3f9a5c]/30 bg-[#fbf8ef]'
                  : 'border border-red-200 bg-red-50'
              }`}
            >
              {data.valid ? (
                <CheckCircle2 className="h-7 w-7 shrink-0 text-[#1b6b4f]" />
              ) : (
                <ShieldAlert className="h-7 w-7 shrink-0 text-red-600" />
              )}
              <div>
                <p className="text-sm font-extrabold text-[#0f3b2e]">
                  {data.valid
                    ? 'VALID & ISSUED CERTIFICATE'
                    : `STATUS: ${data.status}`}
                </p>
                {data.revocationReason ? (
                  <p className="text-xs font-semibold text-red-700">
                    Reason: {data.revocationReason}
                  </p>
                ) : null}
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl bg-[#fbf8ef] p-3">
                <dt className="font-semibold text-[#4b5d56]">Certificate #</dt>
                <dd className="mt-0.5 font-extrabold text-[#0f3b2e]">
                  {data.certificateNumber}
                </dd>
              </div>
              <div className="rounded-xl bg-[#fbf8ef] p-3">
                <dt className="font-semibold text-[#4b5d56]">
                  Recipient (Masked)
                </dt>
                <dd className="mt-0.5 font-extrabold text-[#0f3b2e]">
                  {data.maskedStudentName}
                </dd>
              </div>
              <div className="rounded-xl bg-[#fbf8ef] p-3">
                <dt className="font-semibold text-[#4b5d56]">Course</dt>
                <dd className="mt-0.5 font-bold text-[#0f3b2e]">
                  {data.courseName} ({data.courseDuration})
                </dd>
              </div>
              <div className="rounded-xl bg-[#fbf8ef] p-3">
                <dt className="font-semibold text-[#4b5d56]">Institute</dt>
                <dd className="mt-0.5 font-bold text-[#0f3b2e]">
                  {data.instituteName} — {data.branchName}
                </dd>
              </div>
              <div className="rounded-xl bg-[#fbf8ef] p-3">
                <dt className="font-semibold text-[#4b5d56]">Issued Date</dt>
                <dd className="mt-0.5 font-bold text-[#0f3b2e]">
                  {new Date(data.issuedAt).toLocaleDateString('en-IN')}
                </dd>
              </div>
              {data.grade ? (
                <div className="rounded-xl bg-[#fbf8ef] p-3">
                  <dt className="font-semibold text-[#4b5d56]">Grade</dt>
                  <dd className="mt-0.5 font-bold text-[#d9a521]">
                    {data.grade}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        )}
      </div>
    </main>
  );
}

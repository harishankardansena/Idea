import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, Loader2, Phone, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';

function normalizeIndianPhone(input: string): string {
  const trimmed = input.trim().replace(/\s+/g, '');
  if (/^\d{10}$/.test(trimmed)) {
    return `+91${trimmed}`;
  }
  return trimmed;
}

export function LoginPage() {
  const { sendOtp, verifyOtp } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneInput, setPhoneInput] = useState('+919999999999');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [devHintOtp, setDevHintOtp] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const formatted = normalizeIndianPhone(phoneInput);
    if (formatted.length < 10) {
      setError('Enter a valid 10-digit mobile number or E.164 phone (e.g. +919999999999).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await sendOtp(formatted);
      setNormalizedPhone(formatted);
      setDevHintOtp(res.devOtp || null);
      setStep('otp');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send OTP.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (otp.trim().length < 4) {
      setError('Please enter the verification OTP.');
      return;
    }

    setSubmitting(true);
    try {
      await verifyOtp(normalizedPhone, otp.trim());
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'OTP verification failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-500/30">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            CHS Operations Console
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Chhattisgarh Home Services • Bilaspur Pilot Admin
          </p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-200 sm:p-8">
          {error && (
            <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {step === 'phone' ? (
            <form onSubmit={handleSendOtp} className="space-y-5">
              <div>
                <label
                  htmlFor="admin-phone"
                  className="block text-sm font-medium text-slate-700"
                >
                  Admin Mobile Number
                </label>
                <div className="relative mt-1.5">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-phone"
                    type="tel"
                    autoFocus
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+919999999999"
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Restricted to accounts with <code className="font-semibold text-slate-700">ADMIN</code> role.
                </p>
              </div>

              <div className="rounded-lg border border-indigo-100 bg-indigo-50/70 p-3 text-xs text-indigo-800">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Sparkles className="h-3.5 w-3.5" />
                  Dev Environment Hint
                </div>
                <p className="mt-1 text-indigo-700">
                  In local/dev mode, use your seeded admin phone (e.g.{' '}
                  <button
                    type="button"
                    onClick={() => setPhoneInput('+919999999999')}
                    className="font-mono font-semibold underline hover:text-indigo-900"
                  >
                    +919999999999
                  </button>
                  ) and check the mock OTP hint on the next step.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending OTP…
                  </>
                ) : (
                  <>
                    Send OTP
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="admin-otp" className="block text-sm font-medium text-slate-700">
                    Enter Verification OTP
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('phone');
                      setOtp('');
                      setError(null);
                    }}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Change number
                  </button>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Sent to <span className="font-medium text-slate-700">{normalizedPhone}</span>
                </p>

                <div className="relative mt-2">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-otp"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit OTP"
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm tracking-widest text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    <span className="font-semibold">Dev Mock OTP:</span>{' '}
                    <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-bold">
                      {devHintOtp || '123456'}
                    </code>
                  </span>
                  <button
                    type="button"
                    onClick={() => setOtp(devHintOtp || '123456')}
                    className="rounded bg-amber-200/80 px-2 py-1 font-semibold text-amber-900 hover:bg-amber-200"
                  >
                    Fill OTP
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying…
                  </>
                ) : (
                  'Verify & Sign In'
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

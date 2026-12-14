import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  Star,
  XCircle,
} from 'lucide-react';
import { PLATFORM_CONSTANTS, VerificationStatus } from '@chs/shared';
import { api, ApiError } from '@/lib/api';
import { formatDateTimeIst, formatInrFromPaise, normalizeList } from '@/lib/format';
import { AdminProvider, ProviderDocumentItem } from '@/types/admin';
import { Badge, VerificationBadge } from '@/components/StatusBadge';
import { Modal } from '@/components/Modal';

type FilterTab = 'ALL' | VerificationStatus;

export function ProvidersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = (searchParams.get('status') as FilterTab) || 'ALL';

  const [statusFilter, setStatusFilter] = useState<FilterTab>(
    ['ALL', 'PENDING', 'VERIFIED', 'REJECTED'].includes(initialStatus) ? initialStatus : 'ALL'
  );
  const [search, setSearch] = useState('');
  const [providers, setProviders] = useState<AdminProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Inspection & verification modal
  const [selectedProvider, setSelectedProvider] = useState<AdminProvider | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [openingDocId, setOpeningDocId] = useState<string | null>(null);

  const fetchProviders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminProvider[] | { items: AdminProvider[] }>('/admin/providers', {
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        search: search.trim() || undefined,
      });
      setProviders(normalizeList(res));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load providers.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchProviders();
  }, [fetchProviders]);

  const filteredProviders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter((p) => {
      if (statusFilter !== 'ALL' && p.verificationStatus !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        p.user?.name,
        p.user?.phone,
        p.activeCity?.city,
        p.activeCity?.name,
        ...(p.skills || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [providers, statusFilter, search]);

  function handleTabChange(tab: FilterTab) {
    setStatusFilter(tab);
    if (tab === 'ALL') {
      searchParams.delete('status');
    } else {
      searchParams.set('status', tab);
    }
    setSearchParams(searchParams, { replace: true });
  }

  async function handleOpenInspect(provider: AdminProvider) {
    setSelectedProvider(provider);
    setRejectionReason(provider.rejectionReason || '');
    setActionError(null);

    // Fetch detailed provider (with signed document URLs if backend provides them on detail endpoint)
    try {
      const detail = await api.get<AdminProvider>(`/admin/providers/${provider.id}`);
      if (detail && detail.id) {
        setSelectedProvider(detail);
      }
    } catch {
      // Fallback to list row data if detail endpoint is not distinct
    }
  }

  async function handleOpenDocument(doc: ProviderDocumentItem) {
    if (!selectedProvider) return;
    setActionError(null);

    const directUrl = doc.signedUrl || doc.url;
    if (directUrl) {
      window.open(directUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    setOpeningDocId(doc.id);
    try {
      const res = await api.get<{ signedUrl?: string; url?: string }>(
        `/admin/providers/${selectedProvider.id}/documents/${doc.id}/url`
      );
      const url = res?.signedUrl || res?.url;
      if (!url) {
        throw new Error('Signed URL was not returned by the server.');
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : `Unable to fetch R2 signed URL for key "${doc.r2ObjectKey}".`
      );
    } finally {
      setOpeningDocId(null);
    }
  }

  async function handleVerify(status: VerificationStatus.VERIFIED | VerificationStatus.REJECTED) {
    if (!selectedProvider) return;
    setActionError(null);

    if (status === VerificationStatus.REJECTED && !rejectionReason.trim()) {
      setActionError('Please provide a clear rejection reason so the provider can re-upload.');
      return;
    }

    setVerifying(true);
    try {
      await api.patch(`/admin/providers/${selectedProvider.id}/verify`, {
        status,
        verificationStatus: status,
        rejectionReason: status === VerificationStatus.REJECTED ? rejectionReason.trim() : undefined,
      });

      setSelectedProvider(null);
      await fetchProviders();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Verification update failed.');
    } finally {
      setVerifying(false);
    }
  }

  const tabs: Array<{ key: FilterTab; label: string }> = [
    { key: 'ALL', label: 'All Providers' },
    { key: VerificationStatus.PENDING, label: 'Pending KYC' },
    { key: VerificationStatus.VERIFIED, label: 'Verified' },
    { key: VerificationStatus.REJECTED, label: 'Rejected' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Providers & KYC Verification
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Inspect private R2 KYC documents, approve service professionals, and monitor cash ledger balances.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleTabChange(tab.key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.key
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, skill, city…"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Providers Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Provider</th>
                <th className="px-5 py-3.5">Zone & Categories</th>
                <th className="px-5 py-3.5">Performance</th>
                <th className="px-5 py-3.5">Ledger Balance</th>
                <th className="px-5 py-3.5">KYC Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" />
                    <p className="mt-2 text-xs">Loading providers…</p>
                  </td>
                </tr>
              ) : filteredProviders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                    No providers match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredProviders.map((provider) => {
                  const isCapBreached =
                    provider.ledgerBalancePaise <=
                    PLATFORM_CONSTANTS.CASH_COMMISSION_MIN_LEDGER_PAISE;
                  return (
                    <tr key={provider.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {provider.user?.name || 'Unnamed Provider'}
                          </span>
                          {provider.isOnline && (
                            <span
                              title="Online"
                              className="inline-block h-2 w-2 rounded-full bg-emerald-500"
                            />
                          )}
                        </div>
                        <div className="text-xs text-slate-500">{provider.user?.phone}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {provider.experienceYears} yrs exp • {provider.documents?.length ?? 0} docs
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="text-xs font-medium text-slate-800">
                          {provider.activeCity?.city || provider.activeCity?.name || '—'}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(provider.categories || []).slice(0, 3).map((c) => (
                            <Badge key={c.categoryId} variant="slate">
                              {c.category?.name || c.categoryId}
                            </Badge>
                          ))}
                          {(!provider.categories || provider.categories.length === 0) &&
                            (provider.skills || []).slice(0, 3).map((skill) => (
                              <Badge key={skill} variant="slate">
                                {skill}
                              </Badge>
                            ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <div className="flex items-center gap-1 text-xs font-semibold text-slate-800">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {provider.rating.toFixed(1)}
                          <span className="font-normal text-slate-400">
                            ({provider.totalRatings})
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {provider.completedJobs} jobs done
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <div
                          className={`text-sm font-semibold ${
                            provider.ledgerBalancePaise < 0
                              ? 'text-rose-600'
                              : provider.ledgerBalancePaise > 0
                                ? 'text-emerald-600'
                                : 'text-slate-700'
                          }`}
                        >
                          {formatInrFromPaise(provider.ledgerBalancePaise)}
                        </div>
                        {isCapBreached && (
                          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-rose-600">
                            <AlertCircle className="h-3 w-3" />
                            Cash jobs paused
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <VerificationBadge status={provider.verificationStatus} />
                        {provider.rejectionReason && (
                          <p className="mt-1 max-w-[180px] truncate text-[11px] text-rose-600">
                            {provider.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenInspect(provider)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
                        >
                          Inspect KYC
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspect & Verify Provider Modal */}
      <Modal
        isOpen={Boolean(selectedProvider)}
        onClose={() => setSelectedProvider(null)}
        title={selectedProvider?.user?.name || 'Provider KYC Review'}
        subtitle={`${selectedProvider?.user?.phone || ''} • ${
          selectedProvider?.activeCity?.city || 'Zone'
        }`}
        maxWidthClass="max-w-2xl"
        footer={
          selectedProvider && (
            <>
              <button
                type="button"
                onClick={() => setSelectedProvider(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                disabled={verifying}
                onClick={() => handleVerify(VerificationStatus.REJECTED)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                <XCircle className="h-4 w-4" />
                Reject
              </button>
              <button
                type="button"
                disabled={verifying}
                onClick={() => handleVerify(VerificationStatus.VERIFIED)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {verifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Approve Provider
              </button>
            </>
          )
        }
      >
        {selectedProvider && (
          <div className="space-y-5">
            {actionError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {actionError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
              <div>
                <span className="text-slate-500">Current Status</span>
                <div className="mt-1">
                  <VerificationBadge status={selectedProvider.verificationStatus} />
                </div>
              </div>
              <div>
                <span className="text-slate-500">Ledger Balance</span>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {formatInrFromPaise(selectedProvider.ledgerBalancePaise)}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Max Service Radius</span>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {selectedProvider.maxRadiusKm} km
                </p>
              </div>
              <div>
                <span className="text-slate-500">Payout Account Ref</span>
                <p className="mt-1 font-mono text-slate-800">
                  {selectedProvider.payoutAccountReference || 'Not configured'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Skills</span>
                <p className="mt-1 text-slate-800">
                  {selectedProvider.skills?.join(', ') || '—'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Joined</span>
                <p className="mt-1 text-slate-800">
                  {formatDateTimeIst(selectedProvider.createdAt)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Uploaded KYC Documents (Cloudflare R2 Private Bucket)
              </h3>
              {!selectedProvider.documents || selectedProvider.documents.length === 0 ? (
                <p className="mt-2 rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500">
                  No KYC documents uploaded yet.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {selectedProvider.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-slate-900">
                              {doc.docType}
                            </span>
                            <VerificationBadge status={doc.status} />
                          </div>
                          <p className="truncate font-mono text-[11px] text-slate-400">
                            {doc.r2ObjectKey}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={openingDocId === doc.id}
                        onClick={() => handleOpenDocument(doc)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                      >
                        {openingDocId === doc.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ExternalLink className="h-3.5 w-3.5" />
                        )}
                        Inspect Signed URL
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="rejection-reason"
                className="block text-sm font-medium text-slate-700"
              >
                Rejection Reason (required when rejecting)
              </label>
              <textarea
                id="rejection-reason"
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Aadhaar back photo is blurry; please re-upload clear document."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

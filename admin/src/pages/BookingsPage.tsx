import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Star,
  UserPlus,
} from 'lucide-react';
import { BookingStatus, BookingType, PLATFORM_CONSTANTS, VerificationStatus } from '@chs/shared';
import { api, ApiError } from '@/lib/api';
import {
  formatDateTimeIst,
  formatInrFromPaise,
  formatShortDateIst,
  normalizeList,
  shortId,
} from '@/lib/format';
import { AdminBooking, AdminProvider } from '@/types/admin';
import {
  Badge,
  BookingStatusBadge,
  BookingTypeBadge,
  PaymentStatusBadge,
  PricingTypeBadge,
} from '@/components/StatusBadge';
import { Modal } from '@/components/Modal';

const DISPATCHABLE_STATUSES = new Set<BookingStatus>([
  BookingStatus.NO_PROVIDER_FOUND,
  BookingStatus.MATCHING,
  BookingStatus.REQUESTED,
  BookingStatus.SCHEDULED,
]);

export function BookingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQueue = searchParams.get('queue') === 'unassigned';
  const initialAssignId = searchParams.get('assign');

  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<'ALL' | BookingType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BookingStatus>('ALL');
  const [unassignedOnly, setUnassignedOnly] = useState<boolean>(initialQueue);
  const [search, setSearch] = useState('');

  // Detail modal
  const [detailBooking, setDetailBooking] = useState<AdminBooking | null>(null);

  // Manual Dispatch modal
  const [dispatchBooking, setDispatchBooking] = useState<AdminBooking | null>(null);
  const [eligibleProviders, setEligibleProviders] = useState<AdminProvider[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [providerSearch, setProviderSearch] = useState('');
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [dispatching, setDispatching] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<AdminBooking[] | { items: AdminBooking[] }>('/admin/bookings', {
        bookingType: typeFilter === 'ALL' ? undefined : typeFilter,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      });
      const list = normalizeList(res);
      setBookings(list);

      if (initialAssignId) {
        const target = list.find((b) => b.id === initialAssignId);
        if (target) {
          openDispatchModal(target);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, initialAssignId]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  async function openDispatchModal(booking: AdminBooking) {
    setDispatchBooking(booking);
    setSelectedProviderId('');
    setProviderSearch('');
    setDispatchError(null);
    setLoadingProviders(true);

    try {
      const res = await api.get<AdminProvider[] | { items: AdminProvider[] }>('/admin/providers', {
        status: VerificationStatus.VERIFIED,
      });
      setEligibleProviders(normalizeList(res));
    } catch (err) {
      setDispatchError(
        err instanceof ApiError ? err.message : 'Failed to load verified providers.'
      );
    } finally {
      setLoadingProviders(false);
    }
  }

  async function handleAssignProvider() {
    if (!dispatchBooking || !selectedProviderId) return;
    setDispatching(true);
    setDispatchError(null);
    try {
      await api.post(`/admin/bookings/${dispatchBooking.id}/assign`, {
        providerId: selectedProviderId,
      });
      setDispatchBooking(null);
      if (searchParams.has('assign')) {
        searchParams.delete('assign');
        setSearchParams(searchParams, { replace: true });
      }
      await fetchBookings();
    } catch (err) {
      setDispatchError(
        err instanceof ApiError ? err.message : 'Manual dispatch failed. Check provider eligibility.'
      );
    } finally {
      setDispatching(false);
    }
  }

  async function handleAdminCancelBooking(bookingId: string) {
    try {
      await api.patch(`/admin/bookings/${bookingId}`, {
        bookingStatus: BookingStatus.CANCELLED,
        cancellationReason: 'Cancelled by Admin Operations',
      });
      setDetailBooking(null);
      await fetchBookings();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update booking.');
    }
  }

  function toggleUnassignedQueue() {
    const next = !unassignedOnly;
    setUnassignedOnly(next);
    if (next) {
      searchParams.set('queue', 'unassigned');
    } else {
      searchParams.delete('queue');
    }
    setSearchParams(searchParams, { replace: true });
  }

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (typeFilter !== 'ALL' && b.bookingType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && b.bookingStatus !== statusFilter) return false;
      if (unassignedOnly) {
        const isEscalated =
          b.bookingStatus === BookingStatus.NO_PROVIDER_FOUND ||
          b.bookingStatus === BookingStatus.MATCHING;
        if (!isEscalated) return false;
      }
      if (!q) return true;
      const hay = [
        b.id,
        b.customer?.name,
        b.customer?.phone,
        b.provider?.user?.name,
        b.customerAddress,
        b.service?.name,
        b.category?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [bookings, typeFilter, statusFilter, unassignedOnly, search]);

  const filteredDispatchProviders = useMemo(() => {
    const q = providerSearch.trim().toLowerCase();
    return eligibleProviders
      .filter((p) => {
        if (!q) return true;
        const hay = [
          p.user?.name,
          p.user?.phone,
          p.activeCity?.city,
          ...(p.skills || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        // Prioritize same city and online providers
        const aCityMatch = dispatchBooking && a.activeCityId === dispatchBooking.cityId ? 1 : 0;
        const bCityMatch = dispatchBooking && b.activeCityId === dispatchBooking.cityId ? 1 : 0;
        if (aCityMatch !== bCityMatch) return bCityMatch - aCityMatch;
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return b.rating - a.rating;
      });
  }, [eligibleProviders, providerSearch, dispatchBooking]);

  const escalatedCount = bookings.filter(
    (b) =>
      b.bookingStatus === BookingStatus.NO_PROVIDER_FOUND ||
      b.bookingStatus === BookingStatus.MATCHING
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bookings & Manual Dispatch
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor live Instant & Scheduled bookings and manually dispatch unassigned requests.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchBookings}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleUnassignedQueue}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              unassignedOnly
                ? 'bg-rose-600 text-white shadow-sm'
                : 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Needs Dispatch ({escalatedCount})
          </button>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | BookingType)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            aria-label="Filter by booking type"
          >
            <option value="ALL">All Types</option>
            <option value={BookingType.INSTANT}>Instant</option>
            <option value={BookingType.SCHEDULED}>Scheduled</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | BookingStatus)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            aria-label="Filter by booking status"
          >
            <option value="ALL">All Statuses</option>
            {Object.values(BookingStatus).map((st) => (
              <option key={st} value={st}>
                {st.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, customer, address…"
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Bookings Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Booking</th>
                <th className="px-4 py-3.5">Service & Mode</th>
                <th className="px-4 py-3.5">Customer & Address</th>
                <th className="px-4 py-3.5">Provider</th>
                <th className="px-4 py-3.5">Amount / Pay</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" />
                    <p className="mt-2 text-xs">Loading bookings…</p>
                  </td>
                </tr>
              ) : filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">
                    No bookings match the active filters.
                  </td>
                </tr>
              ) : (
                filteredBookings.map((booking) => {
                  const canManualDispatch =
                    DISPATCHABLE_STATUSES.has(booking.bookingStatus) && !booking.providerId;
                  const displayAmount =
                    booking.finalAmountPaise ?? booking.quotedAmountPaise ?? null;

                  return (
                    <tr key={booking.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-4">
                        <span className="font-mono text-xs font-semibold text-slate-800">
                          {shortId(booking.id)}
                        </span>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {formatShortDateIst(booking.createdAt)}
                        </div>
                        {booking.scheduledAt && (
                          <div className="mt-0.5 text-[11px] font-medium text-sky-700">
                            Slot: {formatShortDateIst(booking.scheduledAt)}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <div className="font-semibold text-slate-900">
                          {booking.service?.name || 'Service'}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <BookingTypeBadge type={booking.bookingType} />
                          <PricingTypeBadge type={booking.pricingType} />
                        </div>
                      </td>

                      <td className="max-w-xs px-4 py-4">
                        <div className="font-medium text-slate-900">
                          {booking.customer?.name || 'Customer'}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            {booking.customer?.phone}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-start gap-1 text-xs text-slate-500">
                          <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                          <span className="line-clamp-2">{booking.customerAddress}</span>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        {booking.provider ? (
                          <div>
                            <div className="font-medium text-slate-900">
                              {booking.provider.user?.name || 'Assigned Provider'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {booking.provider.user?.phone}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-rose-600">
                            Unassigned
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <div className="font-semibold text-slate-900">
                          {displayAmount !== null ? formatInrFromPaise(displayAmount) : 'Pending'}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span className="text-[11px] font-medium text-slate-500">
                            {booking.paymentMethod}
                          </span>
                          <PaymentStatusBadge status={booking.paymentStatus} />
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <BookingStatusBadge status={booking.bookingStatus} />
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canManualDispatch && (
                            <button
                              type="button"
                              onClick={() => openDispatchModal(booking)}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Dispatch
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailBooking(booking)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MANUAL DISPATCH MODAL */}
      <Modal
        isOpen={Boolean(dispatchBooking)}
        onClose={() => setDispatchBooking(null)}
        title="Manual Provider Dispatch"
        subtitle={
          dispatchBooking
            ? `${dispatchBooking.service?.name || 'Booking'} (${shortId(
                dispatchBooking.id
              )}) • ${dispatchBooking.customerAddress}`
            : ''
        }
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDispatchBooking(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedProviderId || dispatching}
              onClick={handleAssignProvider}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {dispatching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Assign Selected Provider
            </button>
          </>
        }
      >
        {dispatchBooking && (
          <div className="space-y-4">
            {dispatchError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {dispatchError}
              </div>
            )}

            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              <span className="font-semibold">Booking Info:</span>{' '}
              <BookingStatusBadge status={dispatchBooking.bookingStatus} /> •{' '}
              {dispatchBooking.bookingType} • Payment: {dispatchBooking.paymentMethod}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={providerSearch}
                onChange={(e) => setProviderSearch(e.target.value)}
                placeholder="Search verified providers by name, phone, skill, or city…"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {loadingProviders ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-600" />
                <p className="mt-2">Fetching verified providers…</p>
              </div>
            ) : filteredDispatchProviders.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500">
                No verified providers found matching your search.
              </div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {filteredDispatchProviders.map((prov) => {
                  const isSelected = selectedProviderId === prov.id;
                  const sameCity = prov.activeCityId === dispatchBooking.cityId;
                  const cashBlocked =
                    dispatchBooking.paymentMethod === 'CASH' &&
                    prov.ledgerBalancePaise <=
                      PLATFORM_CONSTANTS.CASH_COMMISSION_MIN_LEDGER_PAISE;

                  return (
                    <button
                      key={prov.id}
                      type="button"
                      onClick={() => setSelectedProviderId(prov.id)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-all ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {prov.user?.name || 'Provider'}
                          </span>
                          <Badge variant={prov.isOnline ? 'emerald' : 'slate'}>
                            {prov.isOnline ? 'Online' : 'Offline'}
                          </Badge>
                          {sameCity && <Badge variant="indigo">Same Zone</Badge>}
                          {cashBlocked && <Badge variant="red">Cash Cap Reached</Badge>}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {prov.user?.phone} • {prov.activeCity?.city || 'Zone'} •{' '}
                          {(prov.skills || []).slice(0, 3).join(', ') || 'General'}
                        </div>
                      </div>

                      <div className="text-right text-xs">
                        <div className="flex items-center justify-end gap-1 font-semibold text-slate-800">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {prov.rating.toFixed(1)}
                        </div>
                        <div className="text-slate-500">{prov.completedJobs} jobs</div>
                        <div
                          className={`mt-0.5 font-medium ${
                            prov.ledgerBalancePaise < 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {formatInrFromPaise(prov.ledgerBalancePaise)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* BOOKING DETAILS MODAL */}
      <Modal
        isOpen={Boolean(detailBooking)}
        onClose={() => setDetailBooking(null)}
        title={`Booking ${shortId(detailBooking?.id)}`}
        subtitle={detailBooking ? `Created ${formatDateTimeIst(detailBooking.createdAt)}` : ''}
        maxWidthClass="max-w-2xl"
        footer={
          detailBooking && (
            <>
              {![
                BookingStatus.COMPLETED,
                BookingStatus.PAYMENT_CONFIRMED,
                BookingStatus.CLOSED,
                BookingStatus.CANCELLED,
              ].includes(detailBooking.bookingStatus) && (
                <button
                  type="button"
                  onClick={() => handleAdminCancelBooking(detailBooking.id)}
                  className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Cancel Booking
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailBooking(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </>
          )
        }
      >
        {detailBooking && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
              <div>
                <span className="text-slate-500">Status</span>
                <div className="mt-1">
                  <BookingStatusBadge status={detailBooking.bookingStatus} />
                </div>
              </div>
              <div>
                <span className="text-slate-500">Type / Pricing</span>
                <div className="mt-1 flex gap-1">
                  <BookingTypeBadge type={detailBooking.bookingType} />
                  <PricingTypeBadge type={detailBooking.pricingType} />
                </div>
              </div>
              <div>
                <span className="text-slate-500">Start OTP</span>
                <p className="mt-1 font-mono text-sm font-bold text-slate-900">
                  {detailBooking.startOtp || '—'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Final Amount</span>
                <p className="mt-1 font-semibold text-slate-900">
                  {detailBooking.finalAmountPaise !== null
                    ? formatInrFromPaise(detailBooking.finalAmountPaise)
                    : '—'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Platform Commission</span>
                <p className="mt-1 font-semibold text-indigo-700">
                  {detailBooking.platformCommissionPaise !== null
                    ? formatInrFromPaise(detailBooking.platformCommissionPaise)
                    : '—'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Payment</span>
                <div className="mt-1 flex items-center gap-1">
                  <span>{detailBooking.paymentMethod}</span>
                  <PaymentStatusBadge status={detailBooking.paymentStatus} />
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Service Address & Description
              </h4>
              <p className="mt-1 text-slate-800">{detailBooking.customerAddress}</p>
              {detailBooking.description && (
                <p className="mt-1 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  {detailBooking.description}
                </p>
              )}
              {detailBooking.cancellationReason && (
                <p className="mt-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
                  Cancellation Reason: {detailBooking.cancellationReason}
                </p>
              )}
            </div>

            {detailBooking.events && detailBooking.events.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Immutable Status Timeline
                </h4>
                <div className="mt-2 space-y-2 border-l-2 border-slate-200 pl-3">
                  {detailBooking.events.map((ev) => (
                    <div key={ev.id} className="text-xs">
                      <span className="font-semibold text-slate-800">{ev.toStatus}</span>
                      {ev.fromStatus && (
                        <span className="text-slate-400"> (from {ev.fromStatus})</span>
                      )}
                      <span className="ml-2 text-slate-500">
                        {formatDateTimeIst(ev.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

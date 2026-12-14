import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  IndianRupee,
  MapPin,
  RefreshCw,
  Ticket,
  UserCheck,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { formatInrFromPaise, formatShortDateIst, shortId } from '@/lib/format';
import { AdminBooking, DashboardMetrics } from '@/types/admin';
import { BookingStatusBadge, BookingTypeBadge } from '@/components/StatusBadge';

export function DashboardPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [unassignedBookings, setUnassignedBookings] = useState<AdminBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashboardData, escalatedData] = await Promise.all([
        api.get<DashboardMetrics>('/admin/dashboard'),
        api
          .get<AdminBooking[] | { items: AdminBooking[] }>('/admin/bookings', {
            status: 'NO_PROVIDER_FOUND',
            limit: 5,
          })
          .catch(() => []),
      ]);

      setMetrics(dashboardData);
      const list = Array.isArray(escalatedData)
        ? escalatedData
        : escalatedData?.items || [];
      setUnassignedBookings(list.slice(0, 5));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const activeEscalatedTotal =
    (metrics?.activeMatchingCount ?? 0) + (metrics?.escalatedCount ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Real-time marketplace pulse across Bilaspur & active Chhattisgarh zones.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Total Bookings</span>
            <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <CalendarCheck className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {loading && !metrics ? '—' : metrics?.totalBookings ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            All instant & scheduled service requests
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Active Matching / Escalated
            </span>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {loading && !metrics ? '—' : activeEscalatedTotal}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics?.activeMatchingCount ?? 0} matching • {metrics?.escalatedCount ?? 0} escalated
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Verified Providers</span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <UserCheck className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {loading && !metrics ? '—' : metrics?.verifiedProviders ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics?.pendingProviders ?? 0} awaiting KYC approval
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Gross Commission</span>
            <div className="rounded-lg bg-sky-50 p-2 text-sky-600">
              <IndianRupee className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {loading && !metrics
              ? '—'
              : formatInrFromPaise(metrics?.grossCommissionPaise ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Platform commission earned on completed jobs
          </p>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link
          to="/bookings?queue=unassigned"
          className="group flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/60 p-5 transition-all hover:border-rose-300 hover:bg-rose-50"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">
              Manual Dispatch Queue
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900">
              {metrics?.escalatedCount ?? unassignedBookings.length} Needs Assignment
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Assign nearby verified providers to NO_PROVIDER_FOUND & MATCHING jobs
            </p>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-rose-600 transition-transform group-hover:translate-x-1" />
        </Link>

        <Link
          to="/providers?status=PENDING"
          className="group flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 p-5 transition-all hover:border-amber-300 hover:bg-amber-50"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              KYC Verification Queue
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900">
              {metrics?.pendingProviders ?? 0} Pending Review
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Inspect Aadhaar/ID documents via R2 signed URLs and approve providers
            </p>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-amber-700 transition-transform group-hover:translate-x-1" />
        </Link>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Operations Shortcuts
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              to="/zones-categories"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <MapPin className="h-3.5 w-3.5 text-indigo-600" />
              Zones & Pricing
            </Link>
            <Link
              to="/ledger-payouts"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
              Cash Dues & Payouts
            </Link>
            <Link
              to="/tickets-audit"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Ticket className="h-3.5 w-3.5 text-amber-600" />
              Tickets ({metrics?.openTicketsCount ?? 0})
            </Link>
          </div>
        </div>
      </div>

      {/* Unassigned Queue Preview */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Escalated / Unassigned Bookings Preview
            </h2>
            <p className="text-xs text-slate-500">
              Bookings that timed out during automated batch matching
            </p>
          </div>
          <Link
            to="/bookings?queue=unassigned"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            Open Dispatch Queue →
          </Link>
        </div>

        {unassignedBookings.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            No escalated bookings right now. Automated matching is handling requests cleanly.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Booking</th>
                  <th className="px-5 py-3">Service</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {unassignedBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-700">
                      {shortId(b.id)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">
                        {b.service?.name || 'Service'}
                      </div>
                      <div className="mt-0.5">
                        <BookingTypeBadge type={b.bookingType} />
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <div className="text-slate-900">{b.customer?.name || 'Customer'}</div>
                      <div className="text-xs text-slate-500">{b.customerAddress}</div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <BookingStatusBadge status={b.bookingStatus} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                      {formatShortDateIst(b.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <Link
                        to={`/bookings?queue=unassigned&assign=${b.id}`}
                        className="inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        Dispatch
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

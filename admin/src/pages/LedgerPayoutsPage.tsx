import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  IndianRupee,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { PLATFORM_CONSTANTS } from '@chs/shared';
import { api, ApiError } from '@/lib/api';
import { formatDateTimeIst, formatInrFromPaise, normalizeList, shortId } from '@/lib/format';
import {
  AdminProvider,
  CommissionLedgerItem,
  PaymentTransactionItem,
} from '@/types/admin';
import { Badge, PaymentStatusBadge } from '@/components/StatusBadge';
import { Modal } from '@/components/Modal';

type Tab = 'balances' | 'ledger' | 'payments';
type BalanceFilter = 'ALL' | 'NEGATIVE_DUES' | 'POSITIVE_PAYOUT' | 'CAP_BREACHED';

export function LedgerPayoutsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('balances');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('ALL');

  const [providers, setProviders] = useState<AdminProvider[]>([]);
  const [ledgers, setLedgers] = useState<CommissionLedgerItem[]>([]);
  const [payments, setPayments] = useState<PaymentTransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Adjustment / Settlement modal
  const [adjustProvider, setAdjustProvider] = useState<AdminProvider | null>(null);
  const [adjustAmountInr, setAdjustAmountInr] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustType, setAdjustType] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [provRes, ledgerRes, paymentsRes] = await Promise.all([
        api.get<AdminProvider[] | { items: AdminProvider[] }>('/admin/providers'),
        api.get<CommissionLedgerItem[] | { items: CommissionLedgerItem[] }>(
          '/admin/transactions?type=ledger'
        ),
        api.get<PaymentTransactionItem[] | { items: PaymentTransactionItem[] }>(
          '/admin/transactions?type=payments'
        ),
      ]);

      setProviders(normalizeList(provRes));
      setLedgers(normalizeList(ledgerRes));
      setPayments(normalizeList(paymentsRes));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load financial ledger.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    let totalNegativeDuesPaise = 0;
    let totalPositivePayoutPaise = 0;
    let capBreachedCount = 0;

    for (const p of providers) {
      if (p.ledgerBalancePaise < 0) {
        totalNegativeDuesPaise += Math.abs(p.ledgerBalancePaise);
      } else if (p.ledgerBalancePaise > 0) {
        totalPositivePayoutPaise += p.ledgerBalancePaise;
      }
      if (p.ledgerBalancePaise <= PLATFORM_CONSTANTS.CASH_COMMISSION_MIN_LEDGER_PAISE) {
        capBreachedCount += 1;
      }
    }

    return {
      totalNegativeDuesPaise,
      totalPositivePayoutPaise,
      capBreachedCount,
    };
  }, [providers]);

  const filteredProviders = useMemo(() => {
    return providers
      .filter((p) => {
        if (balanceFilter === 'NEGATIVE_DUES') return p.ledgerBalancePaise < 0;
        if (balanceFilter === 'POSITIVE_PAYOUT') return p.ledgerBalancePaise > 0;
        if (balanceFilter === 'CAP_BREACHED') {
          return (
            p.ledgerBalancePaise <= PLATFORM_CONSTANTS.CASH_COMMISSION_MIN_LEDGER_PAISE
          );
        }
        return true;
      })
      .sort((a, b) => a.ledgerBalancePaise - b.ledgerBalancePaise);
  }, [providers, balanceFilter]);

  function openAdjustmentModal(provider: AdminProvider) {
    setAdjustProvider(provider);
    const absRupees = Math.abs(provider.ledgerBalancePaise) / 100;
    setAdjustAmountInr(absRupees > 0 ? String(absRupees) : '');
    setAdjustType(provider.ledgerBalancePaise < 0 ? 'CREDIT' : 'DEBIT');
    setAdjustReason(
      provider.ledgerBalancePaise < 0
        ? 'UPI cash commission settlement received'
        : 'Bank/UPI payout processed'
    );
    setModalError(null);
  }

  async function handleRecordAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustProvider) return;
    const rupees = Number(adjustAmountInr);
    if (!rupees || rupees <= 0) {
      setModalError('Enter a valid INR amount greater than 0.');
      return;
    }

    setSubmitting(true);
    setModalError(null);
    try {
      const signedPaise =
        adjustType === 'CREDIT' ? Math.round(rupees * 100) : -Math.round(rupees * 100);
      await api.post('/admin/commissions', {
        providerId: adjustProvider.id,
        amountPaise: signedPaise,
        entryType: adjustType === 'CREDIT' ? 'ADJUSTMENT' : 'PAYOUT_DEBIT',
        description: adjustReason.trim() || 'Admin ledger settlement',
      });
      setAdjustProvider(null);
      await loadData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : 'Failed to record ledger entry.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Commission Ledger & Payouts
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track negative cash-commission dues (paused below{' '}
            {formatInrFromPaise(PLATFORM_CONSTANTS.CASH_COMMISSION_MIN_LEDGER_PAISE)}) vs positive online payout dues.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-rose-700">
            <span>Cash Commission Dues (Owed to Platform)</span>
            <ArrowDownLeft className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-900">
            {formatInrFromPaise(stats.totalNegativeDuesPaise)}
          </p>
          <p className="mt-1 text-xs text-rose-700">
            {stats.capBreachedCount} provider(s) at or below -₹500 cap
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-emerald-700">
            <span>Payouts Due (Owed to Providers)</span>
            <ArrowUpRight className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-900">
            {formatInrFromPaise(stats.totalPositivePayoutPaise)}
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            Net earnings from online Razorpay bookings
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Ledger Entries Recorded</span>
            <IndianRupee className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{ledgers.length}</p>
          <p className="mt-1 text-xs text-slate-500">
            {payments.length} payment transaction(s) fetched
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
        <button
          type="button"
          onClick={() => setActiveTab('balances')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'balances'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Provider Balances ({providers.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'ledger'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Commission Ledger ({ledgers.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'payments'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Payments ({payments.length})
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white py-14 text-center text-slate-500">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-600" />
          <p className="mt-2 text-xs">Loading ledger & transactions…</p>
        </div>
      ) : (
        <>
          {activeTab === 'balances' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['ALL', 'All Providers'],
                    ['NEGATIVE_DUES', 'Negative (Cash Dues)'],
                    ['POSITIVE_PAYOUT', 'Positive (Payout Due)'],
                    ['CAP_BREACHED', 'Cap Breached (≤ -₹500)'],
                  ] as Array<[BalanceFilter, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setBalanceFilter(key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      balanceFilter === key
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Provider</th>
                        <th className="px-5 py-3.5">Zone</th>
                        <th className="px-5 py-3.5">Payout Account Ref</th>
                        <th className="px-5 py-3.5">Balance</th>
                        <th className="px-5 py-3.5">Settlement Status</th>
                        <th className="px-5 py-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {filteredProviders.map((prov) => {
                        const isNeg = prov.ledgerBalancePaise < 0;
                        const isPos = prov.ledgerBalancePaise > 0;
                        const isCapBreached =
                          prov.ledgerBalancePaise <=
                          PLATFORM_CONSTANTS.CASH_COMMISSION_MIN_LEDGER_PAISE;

                        return (
                          <tr key={prov.id} className="hover:bg-slate-50">
                            <td className="px-5 py-4">
                              <div className="font-semibold text-slate-900">
                                {prov.user?.name || 'Provider'}
                              </div>
                              <div className="text-xs text-slate-500">{prov.user?.phone}</div>
                            </td>
                            <td className="px-5 py-4 text-xs text-slate-700">
                              {prov.activeCity?.city || '—'}
                            </td>
                            <td className="px-5 py-4 font-mono text-xs text-slate-600">
                              {prov.payoutAccountReference || 'Not linked'}
                            </td>
                            <td className="whitespace-nowrap px-5 py-4">
                              <span
                                className={`text-sm font-bold ${
                                  isNeg
                                    ? 'text-rose-600'
                                    : isPos
                                      ? 'text-emerald-600'
                                      : 'text-slate-600'
                                }`}
                              >
                                {formatInrFromPaise(prov.ledgerBalancePaise)}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-5 py-4">
                              {isCapBreached ? (
                                <Badge variant="red">
                                  <AlertCircle className="h-3 w-3" />
                                  Cash Jobs Paused
                                </Badge>
                              ) : isNeg ? (
                                <Badge variant="amber">Cash Dues Owed</Badge>
                              ) : isPos ? (
                                <Badge variant="emerald">Payout Due</Badge>
                              ) : (
                                <Badge variant="slate">Settled</Badge>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-5 py-4 text-right">
                              <button
                                type="button"
                                onClick={() => openAdjustmentModal(prov)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Record Settlement
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredProviders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                            No providers match this balance filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ledger' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Date (IST)</th>
                      <th className="px-5 py-3.5">Provider</th>
                      <th className="px-5 py-3.5">Entry Type</th>
                      <th className="px-5 py-3.5">Booking</th>
                      <th className="px-5 py-3.5">Description</th>
                      <th className="px-5 py-3.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {ledgers.map((entry) => {
                      const isPositive = entry.amountPaise >= 0;
                      return (
                        <tr key={entry.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">
                            {formatDateTimeIst(entry.createdAt)}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="font-medium text-slate-900">
                              {entry.provider?.user?.name || shortId(entry.providerId)}
                            </div>
                            <div className="text-xs text-slate-500">
                              {entry.provider?.user?.phone}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5">
                            <Badge variant={isPositive ? 'emerald' : 'red'}>
                              {entry.entryType.replace(/_/g, ' ')}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                            {entry.bookingId ? shortId(entry.bookingId) : '—'}
                          </td>
                          <td className="max-w-xs px-5 py-3.5 text-xs text-slate-700">
                            {entry.description}
                          </td>
                          <td
                            className={`whitespace-nowrap px-5 py-3.5 text-right font-semibold ${
                              isPositive ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {isPositive ? '+' : ''}
                            {formatInrFromPaise(entry.amountPaise)}
                          </td>
                        </tr>
                      );
                    })}
                    {ledgers.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                          No commission ledger entries recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Date (IST)</th>
                      <th className="px-5 py-3.5">Booking</th>
                      <th className="px-5 py-3.5">Method</th>
                      <th className="px-5 py-3.5">Razorpay ID</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {payments.map((pay) => (
                      <tr key={pay.id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">
                          {formatDateTimeIst(pay.paidAt || pay.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-700">
                          {shortId(pay.bookingId)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-slate-700">
                          {pay.method}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-500">
                          {pay.razorpayPaymentId || pay.razorpayOrderId || '—'}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <PaymentStatusBadge status={pay.status} />
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold text-slate-900">
                          {formatInrFromPaise(pay.amountPaise)}
                        </td>
                      </tr>
                    ))}
                    {payments.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                          No payment transactions found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Settlement / Ledger Adjustment Modal */}
      <Modal
        isOpen={Boolean(adjustProvider)}
        onClose={() => setAdjustProvider(null)}
        title={`Ledger Settlement — ${adjustProvider?.user?.name || 'Provider'}`}
        subtitle={`Current Balance: ${formatInrFromPaise(adjustProvider?.ledgerBalancePaise)}`}
      >
        <form onSubmit={handleRecordAdjustment} className="space-y-4">
          {modalError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {modalError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Settlement Direction</label>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value as 'CREDIT' | 'DEBIT')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="CREDIT">
                Credit (+) — Provider paid cash commission dues to platform
              </option>
              <option value="DEBIT">
                Debit (-) — Platform paid out earnings to provider
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Amount (₹ INR)</label>
            <input
              required
              type="number"
              min="1"
              step="0.01"
              value={adjustAmountInr}
              onChange={(e) => setAdjustAmountInr(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Reference / Notes
            </label>
            <input
              required
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="e.g. UPI UTR #41234567890"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdjustProvider(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Post Ledger Entry
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

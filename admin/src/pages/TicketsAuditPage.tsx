import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  RefreshCw,
  Search,
  Ticket,
} from 'lucide-react';
import { TicketStatus } from '@chs/shared';
import { api, ApiError } from '@/lib/api';
import { formatDateTimeIst, normalizeList, shortId } from '@/lib/format';
import { AdminAuditLog, AdminSupportTicket } from '@/types/admin';
import { Badge, TicketStatusBadge } from '@/components/StatusBadge';
import { Modal } from '@/components/Modal';

type Tab = 'tickets' | 'audit';

export function TicketsAuditPage() {
  const [activeTab, setActiveTab] = useState<Tab>('tickets');
  const [ticketFilter, setTicketFilter] = useState<'ALL' | TicketStatus>('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  const [tickets, setTickets] = useState<AdminSupportTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Ticket resolution modal
  const [selectedTicket, setSelectedTicket] = useState<AdminSupportTicket | null>(null);
  const [ticketStatus, setTicketStatus] = useState<TicketStatus>(TicketStatus.RESOLVED);
  const [resolutionText, setResolutionText] = useState('');
  const [savingTicket, setSavingTicket] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Audit log JSON payload preview
  const [selectedLog, setSelectedLog] = useState<AdminAuditLog | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tRes, aRes] = await Promise.all([
        api.get<AdminSupportTicket[] | { items: AdminSupportTicket[] }>('/admin/support-tickets'),
        api.get<AdminAuditLog[] | { items: AdminAuditLog[] }>('/admin/audit-logs'),
      ]);
      setTickets(normalizeList(tRes));
      setAuditLogs(normalizeList(aRes));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load tickets & audit logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openTicketModal(ticket: AdminSupportTicket) {
    setSelectedTicket(ticket);
    setTicketStatus(
      ticket.status === TicketStatus.OPEN ? TicketStatus.RESOLVED : ticket.status
    );
    setResolutionText(ticket.resolution || '');
    setModalError(null);
  }

  async function handleSaveTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicket) return;
    setSavingTicket(true);
    setModalError(null);

    try {
      await api.patch(`/admin/support-tickets/${selectedTicket.id}`, {
        status: ticketStatus,
        resolution: resolutionText.trim() || null,
      });
      setSelectedTicket(null);
      await loadData();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Failed to update ticket.');
    } finally {
      setSavingTicket(false);
    }
  }

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => ticketFilter === 'ALL' || t.status === ticketFilter);
  }, [tickets, ticketFilter]);

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((log) => {
      const hay = [
        log.action,
        log.entityType,
        log.entityId,
        log.actor?.name,
        log.actor?.phone,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [auditLogs, auditSearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Support Tickets & Audit Logs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Resolve customer/provider complaints and inspect immutable administrative audit trails.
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

      {/* Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
        <button
          type="button"
          onClick={() => setActiveTab('tickets')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'tickets'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Ticket className="h-3.5 w-3.5" />
          Support Tickets ({tickets.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'audit'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ClipboardList className="h-3.5 w-3.5" />
          Admin Audit Logs ({auditLogs.length})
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
          <p className="mt-2 text-xs">Loading records…</p>
        </div>
      ) : (
        <>
          {activeTab === 'tickets' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {(['ALL', ...Object.values(TicketStatus)] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setTicketFilter(status)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      ticketFilter === status
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {status === 'ALL' ? 'All Tickets' : status.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Ticket</th>
                        <th className="px-5 py-3.5">Reporter</th>
                        <th className="px-5 py-3.5">Subject & Message</th>
                        <th className="px-5 py-3.5">Booking</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {filteredTickets.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-5 py-4">
                            <span className="font-mono text-xs font-semibold text-slate-800">
                              {shortId(t.id)}
                            </span>
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {formatDateTimeIst(t.createdAt)}
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <div className="font-medium text-slate-900">
                              {t.reporter?.name || 'User'}
                            </div>
                            <div className="text-xs text-slate-500">{t.reporter?.phone}</div>
                            {t.reporter?.role && (
                              <Badge variant="slate" className="mt-1">
                                {t.reporter.role}
                              </Badge>
                            )}
                          </td>
                          <td className="max-w-sm px-5 py-4">
                            <div className="font-semibold text-slate-900">{t.subject}</div>
                            <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                              {t.message}
                            </p>
                            {t.resolution && (
                              <p className="mt-1 text-xs font-medium text-emerald-700">
                                Resolution: {t.resolution}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-slate-600">
                            {t.bookingId ? shortId(t.bookingId) : '—'}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4">
                            <TicketStatusBadge status={t.status} />
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-right">
                            <button
                              type="button"
                              onClick={() => openTicketModal(t)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Resolve / Update
                            </button>
                          </td>
                        </tr>
                      ))}
                      {filteredTickets.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                            No support tickets found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter by action, entity type, actor…"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
                />
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Timestamp (IST)</th>
                        <th className="px-5 py-3.5">Actor</th>
                        <th className="px-5 py-3.5">Action</th>
                        <th className="px-5 py-3.5">Entity</th>
                        <th className="px-5 py-3.5 text-right">Payload</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {filteredLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">
                            {formatDateTimeIst(log.createdAt)}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="font-medium text-slate-900">
                              {log.actor?.name || shortId(log.actorId)}
                            </div>
                            <div className="text-xs text-slate-500">{log.actor?.phone}</div>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5">
                            <Badge variant="indigo">{log.action}</Badge>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-700">
                            <span className="font-semibold">{log.entityType}</span>{' '}
                            <span className="font-mono text-slate-500">
                              ({shortId(log.entityId)})
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedLog(log)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              View JSON
                            </button>
                          </td>
                        </tr>
                      ))}
                      {filteredLogs.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                            No audit logs recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Resolve Ticket Modal */}
      <Modal
        isOpen={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={`Ticket ${shortId(selectedTicket?.id)}`}
        subtitle={selectedTicket?.subject}
      >
        {selectedTicket && (
          <form onSubmit={handleSaveTicket} className="space-y-4">
            {modalError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {modalError}
              </div>
            )}

            <div className="rounded-lg bg-slate-50 p-3.5 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">Reported Issue:</p>
              <p className="mt-1 whitespace-pre-wrap">{selectedTicket.message}</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Ticket Status</label>
              <select
                value={ticketStatus}
                onChange={(e) => setTicketStatus(e.target.value as TicketStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.values(TicketStatus).map((st) => (
                  <option key={st} value={st}>
                    {st.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Resolution Notes
              </label>
              <textarea
                rows={3}
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
                placeholder="Document steps taken, refund approved, or customer contact notes…"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTicket}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {savingTicket ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Save Update
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Audit Log Payload Modal */}
      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={`Audit Entry: ${selectedLog?.action || ''}`}
        subtitle={
          selectedLog
            ? `${selectedLog.entityType} (${selectedLog.entityId}) • ${formatDateTimeIst(
                selectedLog.createdAt
              )}`
            : ''
        }
      >
        {selectedLog && (
          <pre className="max-h-96 overflow-auto rounded-xl bg-slate-900 p-4 font-mono text-xs text-slate-100">
            {JSON.stringify(selectedLog.payload ?? {}, null, 2)}
          </pre>
        )}
      </Modal>
    </div>
  );
}

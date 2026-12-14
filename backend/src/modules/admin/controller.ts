import { Request, Response } from 'express';
import { BookingStatus, TicketStatus, UserRole, UserStatus, VerificationStatus } from '@chs/shared';
import * as adminService from './service';

export async function dashboardHandler(_req: Request, res: Response): Promise<void> {
  const stats = await adminService.getDashboardStats();
  res.status(200).json({ success: true, data: stats });
}

export async function listUsersHandler(req: Request, res: Response): Promise<void> {
  const result = await adminService.listUsers({
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 20),
    role: req.query.role as UserRole | undefined,
    status: req.query.status as UserStatus | undefined,
    search: req.query.search as string | undefined,
  });
  res.status(200).json({ success: true, data: result });
}

export async function updateUserStatusHandler(req: Request, res: Response): Promise<void> {
  const user = await adminService.updateUserStatus(req.params.id, req.body.status, req.user!.id);
  res.status(200).json({ success: true, data: user });
}

export async function listProvidersHandler(req: Request, res: Response): Promise<void> {
  const result = await adminService.listProviders({
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 20),
    verificationStatus: req.query.verificationStatus as VerificationStatus | undefined,
    cityId: req.query.cityId as string | undefined,
    isOnline: req.query.isOnline as boolean | undefined,
  });
  res.status(200).json({ success: true, data: result });
}

export async function verifyProviderHandler(req: Request, res: Response): Promise<void> {
  const provider = await adminService.verifyProvider(req.params.id, req.user!.id, req.body);
  res.status(200).json({ success: true, data: provider });
}

export async function listBookingsHandler(req: Request, res: Response): Promise<void> {
  const result = await adminService.listBookings({
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 20),
    status: req.query.status as BookingStatus | undefined,
    cityId: req.query.cityId as string | undefined,
  });
  res.status(200).json({ success: true, data: result });
}

export async function updateBookingHandler(req: Request, res: Response): Promise<void> {
  const booking = await adminService.adminUpdateBooking(req.params.id, req.user!.id, req.body);
  res.status(200).json({ success: true, data: booking });
}

export async function assignBookingHandler(req: Request, res: Response): Promise<void> {
  const booking = await adminService.assignBookingManually(
    req.params.id,
    req.body.providerId,
    req.user!.id,
  );
  res.status(200).json({ success: true, data: booking });
}

export async function listCommissionsHandler(_req: Request, res: Response): Promise<void> {
  const commissions = await adminService.listCommissions();
  res.status(200).json({ success: true, data: commissions });
}

export async function upsertCommissionHandler(req: Request, res: Response): Promise<void> {
  const updated = await adminService.updateCategoryCommission(
    req.body.categoryId,
    req.body.commissionPercent,
    req.user!.id,
  );
  res.status(200).json({ success: true, data: updated });
}

export async function updateCommissionHandler(req: Request, res: Response): Promise<void> {
  const updated = await adminService.updateCategoryCommission(
    req.params.id,
    req.body.commissionPercent,
    req.user!.id,
  );
  res.status(200).json({ success: true, data: updated });
}

export async function resetCommissionHandler(req: Request, res: Response): Promise<void> {
  const updated = await adminService.resetCategoryCommission(req.params.id, req.user!.id);
  res.status(200).json({ success: true, data: updated });
}

export async function listTransactionsHandler(req: Request, res: Response): Promise<void> {
  const result = await adminService.listTransactions({
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 20),
    type: (req.query.type as 'payments' | 'ledger' | 'payouts') ?? 'payments',
  });
  res.status(200).json({ success: true, data: result });
}

export async function listSupportTicketsHandler(req: Request, res: Response): Promise<void> {
  const result = await adminService.listSupportTickets({
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 20),
    status: req.query.status as TicketStatus | undefined,
  });
  res.status(200).json({ success: true, data: result });
}

export async function updateSupportTicketHandler(req: Request, res: Response): Promise<void> {
  const ticket = await adminService.updateSupportTicket(req.params.id, req.user!.id, req.body);
  res.status(200).json({ success: true, data: ticket });
}

export async function listAuditLogsHandler(req: Request, res: Response): Promise<void> {
  const result = await adminService.listAuditLogs({
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 20),
  });
  res.status(200).json({ success: true, data: result });
}

export async function createSupportTicketHandler(req: Request, res: Response): Promise<void> {
  const ticket = await adminService.createSupportTicket(req.user!.id, req.body);
  res.status(201).json({ success: true, data: ticket });
}

export async function listMySupportTicketsHandler(req: Request, res: Response): Promise<void> {
  const tickets = await adminService.listMySupportTickets(req.user!.id);
  res.status(200).json({ success: true, data: tickets });
}

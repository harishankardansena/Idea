import { Request, Response } from 'express';
import * as quotationService from './service';

export async function createQuotationHandler(req: Request, res: Response): Promise<void> {
  const quotation = await quotationService.submitQuotation(req.params.id, req.user!.id, req.body);
  res.status(201).json({ success: true, data: quotation });
}

export async function listBookingQuotationsHandler(req: Request, res: Response): Promise<void> {
  const quotations = await quotationService.listBookingQuotations(req.params.id, req.user!);
  res.status(200).json({ success: true, data: quotations });
}

export async function acceptQuotationHandler(req: Request, res: Response): Promise<void> {
  const booking = await quotationService.acceptQuotation(req.params.id, req.user!.id);
  res.status(200).json({ success: true, data: booking });
}

export async function rejectQuotationHandler(req: Request, res: Response): Promise<void> {
  const quotation = await quotationService.rejectQuotation(req.params.id, req.user!.id);
  res.status(200).json({ success: true, data: quotation });
}

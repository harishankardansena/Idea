import { Request, Response } from 'express';
import { BookingStatus } from '@chs/shared';
import * as bookingService from './service';

export async function createBookingHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.createBooking(req.user!.id, req.body);
  res.status(201).json({ success: true, data: booking });
}

export async function listBookingsHandler(req: Request, res: Response): Promise<void> {
  const result = await bookingService.listBookings(req.user!, {
    status: req.query.status as BookingStatus | undefined,
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 20),
  });
  res.status(200).json({ success: true, data: result });
}

export async function getBookingByIdHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.getBookingById(req.params.id, req.user!);
  res.status(200).json({ success: true, data: booking });
}

export async function cancelBookingHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.cancelBooking(req.params.id, req.user!, req.body?.reason);
  res.status(200).json({ success: true, data: booking });
}

export async function enRouteBookingHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.markProviderEnRoute(req.params.id, req.user!.id);
  res.status(200).json({ success: true, data: booking });
}

export async function arrivedBookingHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.markProviderArrived(req.params.id, req.user!.id);
  res.status(200).json({ success: true, data: booking });
}

export async function startBookingHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.startBookingWithOtp(
    req.params.id,
    req.user!.id,
    req.body.otp,
  );
  res.status(200).json({ success: true, data: booking });
}

export async function extraWorkHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.requestExtraWork(req.params.id, req.user!.id, req.body);
  res.status(200).json({ success: true, data: booking });
}

export async function respondExtraWorkHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.respondToExtraWork(
    req.params.id,
    req.user!.id,
    req.body.approved,
  );
  res.status(200).json({ success: true, data: booking });
}

export async function completeBookingHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.completeBooking(req.params.id, req.user!.id, req.body);
  res.status(200).json({ success: true, data: booking });
}

export async function confirmCompletionHandler(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.confirmBookingCompletion(req.params.id, req.user!.id);
  res.status(200).json({ success: true, data: booking });
}

export async function reviewBookingHandler(req: Request, res: Response): Promise<void> {
  const review = await bookingService.reviewBooking(req.params.id, req.user!.id, req.body);
  res.status(201).json({ success: true, data: review });
}

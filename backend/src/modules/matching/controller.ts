import { Request, Response } from 'express';
import * as matchingService from './service';

export async function acceptOfferHandler(req: Request, res: Response): Promise<void> {
  const booking = await matchingService.acceptOffer(req.user!.id, req.params.offerId);
  res.status(200).json({ success: true, data: booking });
}

export async function rejectOfferHandler(req: Request, res: Response): Promise<void> {
  const offer = await matchingService.rejectOffer(req.user!.id, req.params.offerId);
  res.status(200).json({ success: true, data: offer });
}

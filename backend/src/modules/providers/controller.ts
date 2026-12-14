import { Request, Response } from 'express';
import * as providerService from './service';

export async function registerProviderHandler(req: Request, res: Response): Promise<void> {
  const provider = await providerService.registerProvider(req.user!.id, req.body);
  res.status(201).json({ success: true, data: provider });
}

export async function uploadDocumentHandler(req: Request, res: Response): Promise<void> {
  const result = await providerService.createProviderDocumentUpload(req.user!.id, req.body);
  res.status(201).json({ success: true, data: result });
}

export async function getProfileHandler(req: Request, res: Response): Promise<void> {
  const profile = await providerService.getProviderProfile(req.user!.id);
  res.status(200).json({ success: true, data: profile });
}

export async function updateAvailabilityHandler(req: Request, res: Response): Promise<void> {
  const updated = await providerService.updateProviderAvailability(req.user!.id, req.body);
  res.status(200).json({ success: true, data: updated });
}

export async function updateLocationHandler(req: Request, res: Response): Promise<void> {
  const updated = await providerService.updateProviderLocation(req.user!.id, req.body);
  res.status(200).json({ success: true, data: updated });
}

export async function nearbyProvidersHandler(req: Request, res: Response): Promise<void> {
  const providers = await providerService.findNearbyProviders({
    lat: Number(req.query.lat),
    lng: Number(req.query.lng),
    categoryId: req.query.categoryId as string | undefined,
    cityId: req.query.cityId as string | undefined,
    radiusKm: Number(req.query.radiusKm ?? 12),
  });
  res.status(200).json({ success: true, data: providers });
}

export async function getRequestsHandler(req: Request, res: Response): Promise<void> {
  const requests = await providerService.getProviderRequests(req.user!.id);
  res.status(200).json({ success: true, data: requests });
}

export async function getEarningsHandler(req: Request, res: Response): Promise<void> {
  const earnings = await providerService.getProviderEarnings(req.user!.id);
  res.status(200).json({ success: true, data: earnings });
}

export async function getPayoutsHandler(req: Request, res: Response): Promise<void> {
  const payouts = await providerService.getProviderPayouts(req.user!.id);
  res.status(200).json({ success: true, data: payouts });
}

export async function getProviderByIdHandler(req: Request, res: Response): Promise<void> {
  const provider = await providerService.getProviderPublicById(req.params.id);
  res.status(200).json({ success: true, data: provider });
}

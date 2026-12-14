import { Request, Response } from 'express';
import * as zoneService from './service';

export async function listActiveZonesHandler(_req: Request, res: Response): Promise<void> {
  const zones = await zoneService.listActiveZones();
  res.status(200).json({ success: true, data: zones });
}

export async function listAllZonesHandler(_req: Request, res: Response): Promise<void> {
  const zones = await zoneService.listAllZones();
  res.status(200).json({ success: true, data: zones });
}

export async function createZoneHandler(req: Request, res: Response): Promise<void> {
  const zone = await zoneService.createZone(req.body);
  res.status(201).json({ success: true, data: zone });
}

export async function updateZoneHandler(req: Request, res: Response): Promise<void> {
  const zone = await zoneService.updateZone(req.params.id, req.body);
  res.status(200).json({ success: true, data: zone });
}

export async function deleteZoneHandler(req: Request, res: Response): Promise<void> {
  const result = await zoneService.deleteZone(req.params.id);
  res.status(200).json({ success: true, data: result });
}

import { Request, Response } from 'express';
import * as addressService from './service';

export async function createAddressHandler(req: Request, res: Response): Promise<void> {
  const address = await addressService.createAddress(req.user!.id, req.body);
  res.status(201).json({ success: true, data: address });
}

export async function listAddressesHandler(req: Request, res: Response): Promise<void> {
  const addresses = await addressService.listUserAddresses(req.user!.id);
  res.status(200).json({ success: true, data: addresses });
}

export async function updateAddressHandler(req: Request, res: Response): Promise<void> {
  const address = await addressService.updateAddress(req.user!.id, req.params.id, req.body);
  res.status(200).json({ success: true, data: address });
}

export async function deleteAddressHandler(req: Request, res: Response): Promise<void> {
  const result = await addressService.deleteAddress(req.user!.id, req.params.id);
  res.status(200).json({ success: true, data: result });
}

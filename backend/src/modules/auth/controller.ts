import { Request, Response } from 'express';
import * as authService from './service';

export async function sendOtpHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.sendOtp(req.body.phone);
  res.status(200).json({ success: true, data: result });
}

export async function verifyOtpHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.verifyOtp(req.body);
  res.status(200).json({ success: true, data: result });
}

export async function refreshHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.refreshAuthTokens(req.body.refreshToken);
  res.status(200).json({ success: true, data: result });
}

export async function logoutHandler(req: Request, res: Response): Promise<void> {
  const result = await authService.logoutUser({
    userId: req.user?.id,
    refreshToken: req.body?.refreshToken,
    allDevices: req.body?.allDevices,
  });
  res.status(200).json({ success: true, data: result });
}

export async function meHandler(req: Request, res: Response): Promise<void> {
  const user = await authService.getCurrentUser(req.user!.id);
  res.status(200).json({ success: true, data: user });
}

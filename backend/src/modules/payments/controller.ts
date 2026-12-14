import { Request, Response } from 'express';
import * as paymentService from './service';

export async function createOrderHandler(req: Request, res: Response): Promise<void> {
  const result = await paymentService.createPaymentOrder(req.user!, req.body.bookingId);
  res.status(201).json({ success: true, data: result });
}

export async function hostedCheckoutHandler(req: Request, res: Response): Promise<void> {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const html = await paymentService.getHostedCheckoutHtml(req.params.orderId, token);
  res.removeHeader('Content-Security-Policy');
  res.status(200).type('html').send(html);
}

export async function completeHostedCheckoutHandler(req: Request, res: Response): Promise<void> {
  const html = await paymentService.completeHostedCheckout({
    token: String(req.body?.token ?? ''),
    razorpayOrderId: String(req.body?.razorpayOrderId ?? ''),
    razorpayPaymentId: String(req.body?.razorpayPaymentId ?? ''),
    razorpaySignature: String(req.body?.razorpaySignature ?? ''),
  });
  res.removeHeader('Content-Security-Policy');
  res.status(200).type('html').send(html);
}

export async function verifyPaymentHandler(req: Request, res: Response): Promise<void> {
  const payment = await paymentService.verifyPayment(req.user!, req.body);
  res.status(200).json({ success: true, data: payment });
}

export async function webhookHandler(req: Request, res: Response): Promise<void> {
  const signature = req.header('x-razorpay-signature');
  const eventId = req.header('x-razorpay-event-id');
  const result = await paymentService.processRazorpayWebhook({
    rawBody: req.rawBody,
    signature,
    eventIdHeader: eventId,
    body: req.body,
  });
  res.status(200).json({ success: true, data: result });
}

export async function paymentHistoryHandler(req: Request, res: Response): Promise<void> {
  const result = await paymentService.getPaymentHistory(req.user!, {
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 20),
  });
  res.status(200).json({ success: true, data: result });
}

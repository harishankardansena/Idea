import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { PaymentMethod, PaymentStatus, SOCKET_EVENTS, UserRole } from '@chs/shared';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import {
  getRazorpayClient,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../../config/payment';
import { AppError } from '../../middleware/errorHandler';
import { calculateCommissionAndPayout } from '../../utils/bookingUtils';
import { emitToRoom } from '../../utils/socketEmitter';

async function settleOnlinePayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  webhookEventId?: string;
  expectedBookingId?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { razorpayOrderId: params.razorpayOrderId },
      include: {
        booking: {
          include: {
            category: true,
          },
        },
      },
    });

    if (!payment) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment order not found');
    }

    if (params.expectedBookingId && payment.bookingId !== params.expectedBookingId) {
      throw new AppError(400, 'BOOKING_MISMATCH', 'Order does not belong to this booking');
    }

    const updatedPayment =
      payment.status === PaymentStatus.PAID
        ? payment
        : await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.PAID,
              razorpayPaymentId: params.razorpayPaymentId,
              ...(params.razorpaySignature ? { razorpaySignature: params.razorpaySignature } : {}),
              ...(params.webhookEventId ? { webhookEventId: params.webhookEventId } : {}),
              paidAt: payment.paidAt ?? new Date(),
            },
          });

    if (payment.status === PaymentStatus.PAID && params.webhookEventId && !payment.webhookEventId) {
      await tx.payment.update({
        where: { id: payment.id },
        data: { webhookEventId: params.webhookEventId },
      });
    }

    const { platformCommissionPaise, providerNetPaise } = calculateCommissionAndPayout(
      payment.amountPaise,
      payment.booking.category.commissionPercent,
    );

    await tx.booking.update({
      where: { id: payment.bookingId },
      data: {
        paymentMethod: PaymentMethod.ONLINE,
        paymentStatus: PaymentStatus.PAID,
        ...(payment.booking.finalAmountPaise === null
          ? { finalAmountPaise: payment.amountPaise }
          : {}),
        ...(payment.booking.platformCommissionPaise === null
          ? { platformCommissionPaise }
          : {}),
      },
    });

    if (payment.booking.providerId) {
      const existingCredit = await tx.commissionLedger.findFirst({
        where: {
          bookingId: payment.bookingId,
          providerId: payment.booking.providerId,
          entryType: 'ONLINE_EARNING_CREDIT',
        },
      });

      if (!existingCredit && providerNetPaise > 0) {
        await tx.commissionLedger.create({
          data: {
            providerId: payment.booking.providerId,
            bookingId: payment.bookingId,
            entryType: 'ONLINE_EARNING_CREDIT',
            amountPaise: providerNetPaise,
            description: `Online booking earning (${100 - payment.booking.category.commissionPercent}% net) for booking ${payment.bookingId}`,
          },
        });

        await tx.provider.update({
          where: { id: payment.booking.providerId },
          data: {
            ledgerBalancePaise: { increment: providerNetPaise },
          },
        });
      }
    }

    return {
      payment: updatedPayment,
      bookingId: payment.bookingId,
      customerId: payment.booking.customerId,
      providerId: payment.booking.providerId,
    };
  });
}

interface CheckoutTokenPayload {
  type: 'razorpay_checkout';
  orderId: string;
  bookingId: string;
  customerId: string;
}

function signCheckoutToken(payload: Omit<CheckoutTokenPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'razorpay_checkout' }, env.JWT_SECRET, {
    expiresIn: '15m',
  });
}

function verifyCheckoutToken(token: string): CheckoutTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as CheckoutTokenPayload;
    if (decoded.type !== 'razorpay_checkout' || !decoded.orderId || !decoded.bookingId) {
      throw new AppError(401, 'INVALID_CHECKOUT_TOKEN', 'Invalid or expired checkout link');
    }
    return decoded;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'INVALID_CHECKOUT_TOKEN', 'Checkout link expired or invalid');
  }
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function createPaymentOrder(
  actor: { id: string; role: UserRole },
  bookingId: string,
) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { service: true },
  });

  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (actor.role !== UserRole.ADMIN && booking.customerId !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'Only the booking customer can initiate payment');
  }

  if (booking.paymentStatus === PaymentStatus.PAID) {
    throw new AppError(409, 'ALREADY_PAID', 'This booking has already been paid');
  }

  const amountPaise =
    booking.finalAmountPaise ??
    (booking.quotedAmountPaise !== null
      ? booking.quotedAmountPaise + (booking.extraWorkAmountPaise ?? 0)
      : booking.service.basePricePaise);

  if (amountPaise <= 0) {
    throw new AppError(400, 'INVALID_PAYABLE_AMOUNT', 'Payable amount must be greater than zero');
  }

  const razorpay = getRazorpayClient();
  let order: { id: string; amount: number; currency: string; receipt: string; status: string };

  if (razorpay) {
    const rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: booking.id,
      notes: {
        bookingId: booking.id,
        customerId: booking.customerId,
      },
    });
    order = {
      id: rzpOrder.id,
      amount: Number(rzpOrder.amount),
      currency: rzpOrder.currency,
      receipt: rzpOrder.receipt ?? booking.id,
      status: rzpOrder.status,
    };
  } else {
    order = {
      id: `order_mock_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      amount: amountPaise,
      currency: 'INR',
      receipt: booking.id,
      status: 'created',
    };
  }

  const payment = await prisma.payment.create({
    data: {
      bookingId: booking.id,
      method: PaymentMethod.ONLINE,
      amountPaise,
      status: PaymentStatus.PENDING,
      razorpayOrderId: order.id,
    },
  });

  const checkoutToken = signCheckoutToken({
    orderId: order.id,
    bookingId: booking.id,
    customerId: booking.customerId,
  });

  return {
    payment,
    order,
    razorpayKeyId: env.RAZORPAY_KEY_ID ?? 'rzp_test_mock_key',
    isMock: !razorpay,
    checkoutPath: `/payments/checkout/${encodeURIComponent(order.id)}?token=${encodeURIComponent(checkoutToken)}`,
  };
}

export async function getHostedCheckoutHtml(orderId: string, token: string): Promise<string> {
  const payload = verifyCheckoutToken(token);
  if (payload.orderId !== orderId) {
    throw new AppError(400, 'ORDER_MISMATCH', 'Checkout order mismatch');
  }

  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: orderId },
    include: {
      booking: {
        include: {
          service: { select: { name: true } },
          customer: { select: { name: true, phone: true, email: true } },
        },
      },
    },
  });

  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment order not found');
  }

  if (payment.status === PaymentStatus.PAID) {
    return buildCheckoutResultHtml({
      success: true,
      title: 'Payment Already Completed',
      message: 'This booking has already been paid. You can return to the CG Seva app.',
      bookingId: payment.bookingId,
    });
  }

  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError(
      400,
      'RAZORPAY_NOT_CONFIGURED',
      'Razorpay key secret is not configured in backend/.env',
    );
  }

  const amountInr = (payment.amountPaise / 100).toFixed(2);
  const serviceName = escapeHtml(payment.booking.service?.name ?? 'CG Seva Home Service');
  const customerName = escapeHtml(payment.booking.customer?.name ?? 'Customer');
  const customerPhone = escapeHtml(payment.booking.customer?.phone ?? '');
  const customerEmail = escapeHtml(payment.booking.customer?.email ?? 'customer@cgseva.in');
  const safeKeyId = escapeHtml(env.RAZORPAY_KEY_ID);
  const safeOrderId = escapeHtml(orderId);
  const safeToken = escapeHtml(token);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CG Seva — Razorpay Checkout</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; margin: 0; padding: 24px; display: flex; justify-content: center; align-items: center; min-height: 100vh; color: #0f172a; }
    .card { background: #fff; border-radius: 16px; padding: 24px; max-width: 420px; width: 100%; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.08); text-align: center; }
    .badge { display: inline-block; background: #fff7ed; color: #c2410c; font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    .amt { font-size: 32px; font-weight: 800; color: #16a34a; margin: 12px 0; }
    .sub { color: #475569; font-size: 14px; margin-bottom: 20px; }
    button { background: #ea580c; color: #fff; border: none; border-radius: 12px; padding: 14px 20px; font-size: 16px; font-weight: 700; width: 100%; cursor: pointer; }
    .note { margin-top: 12px; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">CG SEVA • RAZORPAY TEST CHECKOUT</div>
    <h1>${serviceName}</h1>
    <div class="amt">₹${amountInr}</div>
    <p class="sub">Order: ${safeOrderId}</p>
    <button id="payBtn" onclick="openRazorpay()">Pay ₹${amountInr} Now</button>
    <p class="note">Opening secure Razorpay checkout...</p>
  </div>

  <form id="verifyForm" method="POST" action="/api/v1/payments/checkout/complete" style="display:none;">
    <input type="hidden" name="token" value="${safeToken}" />
    <input type="hidden" name="razorpayOrderId" id="rzp_order_id" />
    <input type="hidden" name="razorpayPaymentId" id="rzp_payment_id" />
    <input type="hidden" name="razorpaySignature" id="rzp_signature" />
  </form>

  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <script>
    function openRazorpay() {
      var options = {
        key: "${safeKeyId}",
        amount: ${payment.amountPaise},
        currency: "INR",
        name: "CG Seva",
        description: "${serviceName}",
        order_id: "${safeOrderId}",
        prefill: {
          name: "${customerName}",
          contact: "${customerPhone}",
          email: "${customerEmail}"
        },
        theme: { color: "#EA580C" },
        handler: function (response) {
          document.getElementById("rzp_order_id").value = response.razorpay_order_id;
          document.getElementById("rzp_payment_id").value = response.razorpay_payment_id;
          document.getElementById("rzp_signature").value = response.razorpay_signature;
          document.getElementById("verifyForm").submit();
        }
      };
      var rzp = new Razorpay(options);
      rzp.open();
    }
    window.addEventListener("load", function () {
      setTimeout(openRazorpay, 250);
    });
  </script>
</body>
</html>`;
}

function buildCheckoutResultHtml(params: {
  success: boolean;
  title: string;
  message: string;
  bookingId: string;
}): string {
  const color = params.success ? '#16a34a' : '#dc2626';
  const deepLink = `cgseva://booking/${encodeURIComponent(params.bookingId)}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; margin: 0; padding: 24px; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
    .card { background: #fff; border-radius: 16px; padding: 28px; max-width: 420px; width: 100%; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.08); text-align: center; }
    h1 { color: ${color}; font-size: 22px; margin-bottom: 10px; }
    p { color: #334155; font-size: 15px; line-height: 1.5; margin-bottom: 22px; }
    a.btn { display: inline-block; background: #0f172a; color: #fff; text-decoration: none; padding: 14px 22px; border-radius: 12px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtml(params.title)}</h1>
    <p>${escapeHtml(params.message)}</p>
    <a class="btn" href="${deepLink}">Return to CG Seva App</a>
  </div>
</body>
</html>`;
}

export async function completeHostedCheckout(params: {
  token: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): Promise<string> {
  const payload = verifyCheckoutToken(params.token);
  if (payload.orderId !== params.razorpayOrderId) {
    return buildCheckoutResultHtml({
      success: false,
      title: 'Order Mismatch',
      message: 'Payment order did not match this checkout session.',
      bookingId: payload.bookingId,
    });
  }

  const isSignatureValid = verifyRazorpayPaymentSignature({
    orderId: params.razorpayOrderId,
    paymentId: params.razorpayPaymentId,
    signature: params.razorpaySignature,
  });

  if (!isSignatureValid) {
    return buildCheckoutResultHtml({
      success: false,
      title: 'Verification Failed',
      message: 'Razorpay signature verification failed. Please retry from the app.',
      bookingId: payload.bookingId,
    });
  }

  const settled = await settleOnlinePayment({
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    razorpaySignature: params.razorpaySignature,
    expectedBookingId: payload.bookingId,
  });

  emitToRoom(`booking:${settled.bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId: settled.bookingId,
    paymentStatus: PaymentStatus.PAID,
  });
  emitToRoom(`user:${settled.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId: settled.bookingId,
    paymentStatus: PaymentStatus.PAID,
  });
  if (settled.providerId) {
    emitToRoom(`provider:${settled.providerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
      bookingId: settled.bookingId,
      paymentStatus: PaymentStatus.PAID,
    });
  }

  return buildCheckoutResultHtml({
    success: true,
    title: 'Payment Successful!',
    message: `Payment ID ${params.razorpayPaymentId} verified. Your booking is confirmed as PAID.`,
    bookingId: settled.bookingId,
  });
}

export async function verifyPayment(
  actor: { id: string; role: UserRole },
  data: {
    bookingId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  },
) {
  const booking = await prisma.booking.findUnique({ where: { id: data.bookingId } });
  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  if (actor.role !== UserRole.ADMIN && booking.customerId !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot verify payment for another user booking');
  }

  const isSignatureValid = verifyRazorpayPaymentSignature({
    orderId: data.razorpayOrderId,
    paymentId: data.razorpayPaymentId,
    signature: data.razorpaySignature,
  });

  if (!isSignatureValid) {
    throw new AppError(400, 'INVALID_PAYMENT_SIGNATURE', 'Razorpay payment signature verification failed');
  }

  const settled = await settleOnlinePayment({
    razorpayOrderId: data.razorpayOrderId,
    razorpayPaymentId: data.razorpayPaymentId,
    razorpaySignature: data.razorpaySignature,
    expectedBookingId: data.bookingId,
  });

  emitToRoom(`booking:${settled.bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId: settled.bookingId,
    paymentStatus: PaymentStatus.PAID,
  });
  emitToRoom(`user:${settled.customerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
    bookingId: settled.bookingId,
    paymentStatus: PaymentStatus.PAID,
  });
  if (settled.providerId) {
    emitToRoom(`provider:${settled.providerId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
      bookingId: settled.bookingId,
      paymentStatus: PaymentStatus.PAID,
    });
  }

  return settled.payment;
}

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        status?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
      };
    };
  };
}

export async function processRazorpayWebhook(params: {
  rawBody?: Buffer;
  signature?: string;
  eventIdHeader?: string;
  body: RazorpayWebhookPayload;
}) {
  if (!params.rawBody || !params.signature) {
    throw new AppError(400, 'MISSING_WEBHOOK_SIGNATURE', 'Missing raw body or Razorpay signature');
  }

  const isValid = verifyRazorpayWebhookSignature(params.rawBody, params.signature);
  if (!isValid) {
    throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature');
  }

  const eventName = params.body.event ?? 'unknown';
  const paymentEntity = params.body.payload?.payment?.entity;
  const orderEntity = params.body.payload?.order?.entity;
  const razorpayOrderId = paymentEntity?.order_id ?? orderEntity?.id;
  const razorpayPaymentId = paymentEntity?.id;

  const webhookEventId =
    params.eventIdHeader ??
    (razorpayPaymentId ? `${eventName}:${razorpayPaymentId}` : undefined);

  if (webhookEventId) {
    const existing = await prisma.payment.findUnique({
      where: { webhookEventId },
    });
    if (existing) {
      return { received: true, idempotent: true, paymentId: existing.id };
    }
  }

  if (
    (eventName === 'payment.captured' || eventName === 'order.paid') &&
    razorpayOrderId &&
    razorpayPaymentId
  ) {
    const settled = await settleOnlinePayment({
      razorpayOrderId,
      razorpayPaymentId,
      webhookEventId,
    });

    emitToRoom(`booking:${settled.bookingId}`, SOCKET_EVENTS.BOOKING_UPDATED, {
      bookingId: settled.bookingId,
      paymentStatus: PaymentStatus.PAID,
    });

    return {
      received: true,
      idempotent: false,
      paymentId: settled.payment.id,
      bookingId: settled.bookingId,
    };
  }

  if (eventName === 'payment.failed' && razorpayOrderId) {
    await prisma.payment.updateMany({
      where: { razorpayOrderId, status: PaymentStatus.PENDING },
      data: { status: PaymentStatus.FAILED },
    });
  }

  return { received: true, event: eventName };
}

export async function getPaymentHistory(
  actor: { id: string; role: UserRole; providerId?: string },
  query: { page: number; limit: number },
) {
  const where: Record<string, unknown> = {};

  if (actor.role === UserRole.CUSTOMER) {
    where.booking = { customerId: actor.id };
  } else if (actor.role === UserRole.PROVIDER) {
    if (!actor.providerId) {
      return { items: [], total: 0, page: query.page, limit: query.limit };
    }
    where.booking = { providerId: actor.providerId };
  }

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        booking: {
          select: {
            id: true,
            bookingStatus: true,
            paymentMethod: true,
            finalAmountPaise: true,
            service: { select: { id: true, name: true } },
            customer: { select: { id: true, name: true, phone: true } },
          },
        },
      },
    }),
    prisma.payment.count({ where }),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

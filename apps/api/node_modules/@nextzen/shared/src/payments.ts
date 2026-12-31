import { z } from 'zod';

// Online payment of shop orders. Money is integer paise.

/** How long the items are kept for a customer who chose to pay online. */
export const PAY_MINUTES = 15;
export const MAX_ONLINE_PAISE = 50_000_000; // ₹5 lakh, the payment company's limit

/** What the browser needs to open the payment window. One payment covers a whole checkout. */
export interface PaymentStart {
  provider: 'razorpay' | 'mock';
  keyId: string;
  providerOrderId: string;
  amountPaise: number;
  secondsLeft: number;
  customer: { name: string; phone: string };
}
export const paymentConfirmSchema = z
  .object({
    paymentId: z.string().min(5).max(64),
    signature: z.string().regex(/^[0-9a-f]{64}$/),
  })
  .strict();
export type PaymentConfirm = z.infer<typeof paymentConfirmSchema>;

export interface RefundView {
  amountPaise: number;
  status: 'pending' | 'done' | 'failed';
  createdAt: string;
  doneAt: string | null;
}
export interface AdminRefund extends RefundView {
  id: string;
  orderNumber: string;
  customer: { name: string; phone: string };
  paymentId: string | null; // to find it on the payment company's site
  error: string | null;
  reference: string | null; // when staff paid it back another way
}
export const refundListSchema = z.object({
  group: z.enum(['open', 'all']).default('open'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type RefundListQuery = z.output<typeof refundListSchema>;
export const refundDoneSchema = z
  .object({ reference: z.string().trim().min(3, 'Write the UPI or bank reference').max(60) })
  .strict();

/** off = no payment company set up, so only cash on delivery is offered. */
export interface PaymentSetup {
  mode: 'off' | 'mock' | 'test' | 'live';
  webhook: boolean;
}

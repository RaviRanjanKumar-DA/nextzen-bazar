import type { ApiClient, OrderView, PaymentConfirm, PaymentStart } from '@nextzen/shared';

// https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/
const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayAnswer {
  razorpay_payment_id: string;
  razorpay_signature: string;
}
type Razorpay = new (options: object) => { open(): void };
declare global {
  interface Window {
    Razorpay?: Razorpay;
  }
}

let loading: Promise<Razorpay> | null = null;
/** Loaded only when somebody pays, so no other page is slowed down by it. */
function loadRazorpay(): Promise<Razorpay> {
  loading ??= new Promise<Razorpay>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('blocked')));
    s.onerror = () => {
      s.remove();
      reject(new Error('not loaded'));
    };
    document.head.append(s);
  }).catch((e: unknown) => {
    loading = null; // the next tap tries again
    throw e;
  });
  return loading;
}

/** Opens the payment window. null = the customer closed it. */
async function razorpayWindow(s: PaymentStart): Promise<PaymentConfirm | null> {
  const Razorpay = await loadRazorpay();
  return new Promise((resolve) =>
    new Razorpay({
      key: s.keyId,
      order_id: s.providerOrderId,
      amount: s.amountPaise,
      currency: 'INR',
      name: 'NextZen Bazar',
      prefill: { name: s.customer.name, contact: s.customer.phone },
      timeout: s.secondsLeft,
      handler: (a: RazorpayAnswer) =>
        resolve({ paymentId: a.razorpay_payment_id, signature: a.razorpay_signature }),
      modal: { ondismiss: () => resolve(null) },
    }).open(),
  );
}

/** Pays the whole checkout this order belongs to. `ask` replaces the window in development. */
export async function payOnline(
  api: ApiClient,
  orderId: string,
  ask: (s: PaymentStart) => Promise<boolean>,
): Promise<OrderView | null> {
  const s = await api.post<PaymentStart>(`/orders/${orderId}/pay`, {});
  const proof =
    s.provider === 'razorpay'
      ? await razorpayWindow(s)
      : (await ask(s))
        ? await api.post<PaymentConfirm>(`/orders/${orderId}/pay/mock`, {})
        : null;
  return proof && api.post<OrderView>(`/orders/${orderId}/pay/confirm`, proof);
}

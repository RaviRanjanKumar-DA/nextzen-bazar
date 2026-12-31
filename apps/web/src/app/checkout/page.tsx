import { privateMetadata } from '@/lib/private-page';
import { CheckoutView } from './checkout-view';

export const generateMetadata = privateMetadata('checkout.title', '/checkout');

export default function Page() {
  return <CheckoutView />;
}

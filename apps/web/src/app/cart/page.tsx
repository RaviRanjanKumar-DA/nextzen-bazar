import { privateMetadata } from '@/lib/private-page';
import { CartView } from './cart-view';

export const generateMetadata = privateMetadata('nav.cart', '/cart');

export default function Page() {
  return <CartView />;
}

import { privateMetadata } from '@/lib/private-page';
import { OrdersView } from './orders-view';

export const generateMetadata = privateMetadata('nav.orders', '/orders');

export default function Page() {
  return <OrdersView />;
}

import { privateMetadata } from '@/lib/private-page';
import { OrderDetail } from './order-detail';

export const generateMetadata = privateMetadata('nav.orders', '/orders');

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <OrderDetail id={(await params).id} />;
}

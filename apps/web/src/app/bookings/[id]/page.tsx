import { privateMetadata } from '@/lib/private-page';
import { BookingDetail } from './booking-detail';

export const generateMetadata = privateMetadata('bookings.title', '/bookings');

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <BookingDetail id={(await params).id} />;
}

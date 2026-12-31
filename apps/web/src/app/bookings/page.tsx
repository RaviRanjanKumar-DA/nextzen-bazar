import { privateMetadata } from '@/lib/private-page';
import { BookingsView } from './bookings-view';

export const generateMetadata = privateMetadata('bookings.title', '/bookings');

export default function Page() {
  return <BookingsView />;
}

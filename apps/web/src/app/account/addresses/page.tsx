import { privateMetadata } from '@/lib/private-page';
import { AddressesView } from './addresses-view';

export const generateMetadata = privateMetadata('address.title', '/account/addresses');

export default function Page() {
  return <AddressesView />;
}

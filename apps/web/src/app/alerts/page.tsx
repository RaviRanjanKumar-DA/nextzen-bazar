import { privateMetadata } from '@/lib/private-page';
import { AlertsView } from './alerts-view';

export const generateMetadata = privateMetadata('alerts.title', '/alerts');

export default function Page() {
  return <AlertsView />;
}

'use client';

import { PartnerAccountView } from '@/components/partner-account';
import { useVendor } from '../vendor-shell';

export default function VendorAccount() {
  return <PartnerAccountView base="/vendor" name={useVendor().vendor.shopName} />;
}

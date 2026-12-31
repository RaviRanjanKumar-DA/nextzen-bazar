'use client';

import Link from 'next/link';
import { useI18n } from '@/components/i18n-provider';
import { Card } from '@/components/ui/card';
import { ShopForm } from '../shop-form';
import { useVendor } from '../vendor-shell';

export default function VendorSettings() {
  const { t } = useI18n();
  const { vendor, update } = useVendor();
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Link
        href={`/shop/store/${vendor.slug}`}
        className="self-start font-semibold text-primary hover:underline"
      >
        {t('vendor.viewShop')} →
      </Link>
      <Card>
        <ShopForm vendor={vendor} onSaved={update} />
      </Card>
    </div>
  );
}

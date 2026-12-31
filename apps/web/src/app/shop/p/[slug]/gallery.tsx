'use client';

import { useState } from 'react';
import { ProductImage } from '@/components/shop/bits';
import { cn } from '@/lib/utils';

export function Gallery({ ids, icon, name }: { ids: string[]; icon: string; name: string }) {
  const [at, setAt] = useState(0);
  return (
    <div className="flex flex-col gap-3">
      <ProductImage
        id={ids[at] ?? null}
        icon={icon}
        alt={name}
        eager
        className="max-h-[70vh] w-full rounded-lg text-7xl"
      />
      {ids.length > 1 && (
        <div className="flex gap-2 overflow-x-auto p-0.5">
          {ids.map((id, i) => (
            <button
              key={id}
              type="button"
              aria-label={`${name} ${i + 1}`}
              aria-pressed={i === at}
              onClick={() => setAt(i)}
              className={cn(
                'w-16 shrink-0 rounded-md',
                i === at ? 'outline-2 outline-primary' : 'opacity-70',
              )}
            >
              <ProductImage id={id} icon={icon} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

import type { createTranslator } from '@nextzen/i18n';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonVariants } from './ui/button';

/** "How to join" page for shops (/sell) and workers (/work). */
export function JoinSteps({
  t,
  page,
  href,
  children,
}: {
  t: ReturnType<typeof createTranslator>;
  page: 'sell' | 'work';
  href: string;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10">
      <header>
        <h1 className="text-3xl font-extrabold text-balance sm:text-4xl">{t(`${page}.title`)}</h1>
        <p className="mt-3 text-lg text-text-muted">{t(`${page}.intro`)}</p>
      </header>
      <ol className="flex flex-col gap-4">
        {([1, 2, 3, 4] as const).map((n) => (
          <li key={n} className="flex gap-4">
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-on-accent"
            >
              {n}
            </span>
            <div>
              <h2 className="font-bold">{t(`${page}.step${n}`)}</h2>
              <p className="text-text-muted">{t(`${page}.step${n}Text`)}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link href={href} className={`${buttonVariants({ size: 'lg' })} self-start`}>
        {t(`${page}.start`)}
      </Link>
      {children}
    </div>
  );
}

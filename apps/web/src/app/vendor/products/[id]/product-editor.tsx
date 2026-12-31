'use client';

import {
  MAX_IMAGES,
  type CategoryView,
  type ProductInput,
  type VendorProduct,
} from '@nextzen/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { ProductImage } from '@/components/shop/bits';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { controlClass, Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { resizeImage } from '@/lib/resize-image';
import { cityName, parseRupees } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';

type Row = { key: string; id?: string; label: string; mrp: string; price: string; stock: string };
type Status = ProductInput['status'];
let rowKey = 0;
const blankRow = (): Row => ({ key: `n${++rowKey}`, label: '', mrp: '', price: '', stock: '' });

export function ProductEditor({ id }: { id: string | null }) {
  const { t } = useI18n();
  const { data, error } = useLoad(id ?? 'new', async (a) => {
    const [categories, product] = await Promise.all([
      a.get<CategoryView[]>('/shop/categories', { auth: false }),
      id ? a.get<VendorProduct>(`/vendor/products/${id}`) : null,
    ]);
    return { categories, product };
  });
  if (!data) return error ? <Notice kind="error">{error}</Notice> : <p>{t('common.loading')}</p>;
  return <Editor {...data} />;
}

function Editor({
  categories,
  product: p,
}: {
  categories: CategoryView[];
  product: VendorProduct | null;
}) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const router = useRouter();
  const { busy, error, setError, run } = useAction();
  const [name, setName] = useState(p?.name ?? '');
  const [nameHi, setNameHi] = useState(p?.nameHi ?? '');
  const [brand, setBrand] = useState(p?.brand ?? '');
  const [description, setDescription] = useState(p?.description ?? '');
  const [categoryId, setCategoryId] = useState(p?.categoryId ?? '');
  const [status, setStatus] = useState<Status>(
    !p ? 'active' : p.status === 'blocked' ? 'hidden' : p.status,
  );
  const [images, setImages] = useState(p?.imageIds ?? []);
  const [rows, setRows] = useState<Row[]>(
    p?.variants.map((v) => ({
      key: v.id,
      id: v.id,
      label: v.label,
      mrp: String(v.mrpPaise / 100),
      price: String(v.pricePaise / 100),
      stock: String(v.stock),
    })) ?? [blankRow()],
  );
  const edit = (key: string, change: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));

  const upload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].slice(0, MAX_IMAGES - images.length);
    e.target.value = ''; // the same photo can be picked again
    void run(async () => {
      for (const file of files) {
        const blob = await resizeImage(file).catch(() => null);
        if (!blob) return setError(t('vendor.badPhoto', { name: file.name }));
        const f = await api.post<{ id: string }>('/files/images', blob);
        setImages((all) => [...all, f.id]);
      }
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const variants = [];
    for (const r of rows) {
      const mrpPaise = parseRupees(r.mrp || r.price);
      const pricePaise = parseRupees(r.price);
      if (!mrpPaise || !pricePaise) return setError(t('vendor.badPrice'));
      if (pricePaise > mrpPaise) return setError(t('vendor.priceAboveMrp'));
      variants.push({
        ...(r.id ? { id: r.id } : {}),
        label: r.label,
        mrpPaise,
        pricePaise,
        stock: Number(r.stock),
      });
    }
    const body: ProductInput = {
      name,
      nameHi,
      brand,
      description,
      categoryId,
      status,
      imageIds: images,
      variants,
    };
    void run(async () => {
      if (p) await api.put(`/vendor/products/${p.id}`, body);
      else await api.post('/vendor/products', body);
      router.push('/vendor/products');
    });
  };

  return (
    <form onSubmit={submit} className="mx-auto flex max-w-3xl flex-col gap-4">
      <h2 className="text-xl font-bold">{p ? t('vendor.editProduct') : t('vendor.addProduct')}</h2>
      {p?.status === 'blocked' && <Notice kind="error">{t('vendor.blockedText')}</Notice>}

      <Card className="flex flex-col gap-3">
        <h3 className="font-bold">{t('vendor.photos')}</h3>
        <div className="flex flex-wrap gap-3">
          {images.map((id, i) => (
            <div key={id} className="flex w-24 flex-col gap-1">
              <ProductImage id={id} icon="" alt={`${t('vendor.photos')} ${i + 1}`} />
              <button
                type="button"
                className="text-sm text-danger hover:underline"
                onClick={() => setImages(images.filter((x) => x !== id))}
              >
                {t('admin.remove')}
              </button>
            </div>
          ))}
          {images.length < MAX_IMAGES && (
            <label className="flex size-24 cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-border text-center text-sm font-semibold has-focus-visible:outline-2">
              <span aria-hidden className="text-2xl">
                📷
              </span>
              {busy ? t('common.loading') : t('vendor.addPhoto')}
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={busy}
                onChange={upload}
                className="sr-only"
              />
            </label>
          )}
        </div>
        <p className="text-sm text-text-muted">{t('vendor.photoHint')}</p>
      </Card>

      <Card className="grid gap-4 sm:grid-cols-2">
        <Field label={t('vendor.name')}>
          <Input
            required
            minLength={3}
            maxLength={140}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label={t('vendor.nameHi')}>
          <Input
            lang="hi"
            maxLength={140}
            value={nameHi}
            onChange={(e) => setNameHi(e.target.value)}
          />
        </Field>
        <Field label={t('vendor.category')}>
          <select
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className={controlClass}
          >
            <option value="">{t('vendor.choose')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {cityName(c, locale)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('vendor.brand')}>
          <Input maxLength={80} value={brand} onChange={(e) => setBrand(e.target.value)} />
        </Field>
        <Field label={t('admin.description')} className="sm:col-span-2">
          <textarea
            rows={4}
            maxLength={4000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={`${controlClass} py-2`}
          />
        </Field>
      </Card>

      <Card className="flex flex-col gap-4">
        <div>
          <h3 className="font-bold">{t('vendor.sizes')}</h3>
          <p className="text-sm text-text-muted">{t('vendor.sizesHint')}</p>
        </div>
        {rows.map((r) => (
          <div
            key={r.key}
            className="grid grid-cols-2 items-end gap-3 border-t border-border pt-3 sm:grid-cols-5"
          >
            <Field label={t('vendor.size')}>
              <Input
                required
                maxLength={60}
                placeholder="1 kg"
                value={r.label}
                onChange={(e) => edit(r.key, { label: e.target.value })}
              />
            </Field>
            <Field label={t('vendor.price')}>
              <Input
                required
                inputMode="decimal"
                value={r.price}
                onChange={(e) => edit(r.key, { price: e.target.value })}
              />
            </Field>
            <Field label={t('vendor.mrp')}>
              <Input
                inputMode="decimal"
                value={r.mrp}
                onChange={(e) => edit(r.key, { mrp: e.target.value })}
              />
            </Field>
            <Field label={t('vendor.stock')}>
              <Input
                required
                type="number"
                min={0}
                max={100000}
                value={r.stock}
                onChange={(e) => edit(r.key, { stock: e.target.value })}
              />
            </Field>
            <Button
              type="button"
              variant="ghost"
              disabled={rows.length === 1}
              onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
            >
              {t('admin.remove')}
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          disabled={rows.length >= 30}
          onClick={() => setRows([...rows, blankRow()])}
        >
          + {t('vendor.addSize')}
        </Button>
      </Card>

      <Card className="flex flex-col gap-4">
        <Field label={t('vendor.visibility')}>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as Status)}
            className={controlClass}
          >
            {(['active', 'hidden', 'draft'] as const).map((s) => (
              <option key={s} value={s} disabled={s === 'active' && p?.status === 'blocked'}>
                {t(`vendor.status_${s}`)}
              </option>
            ))}
          </select>
        </Field>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="flex gap-2">
          <Button disabled={busy}>{busy ? t('common.loading') : t('common.save')}</Button>
          <Link href="/vendor/products" className={buttonVariants({ variant: 'ghost' })}>
            {t('common.cancel')}
          </Link>
        </div>
      </Card>
    </form>
  );
}

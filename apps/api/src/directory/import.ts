import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { DIRECTORY_LINKS } from '@nextzen/shared';
import { loadEnv } from '../config/env';
import { searchText } from './search-text';

const DATA = resolve(__dirname, '../../data/directory');
const read = <T>(file: string) => JSON.parse(readFileSync(resolve(DATA, file), 'utf8')) as T;

/** Used only if the city row does not exist yet; an existing row is left as it is. */
const CITIES = [
  { slug: 'bettiah', nameEn: 'Bettiah', nameHi: 'बेतिया', lat: 26.8029, lng: 84.503 },
  { slug: 'motihari', nameEn: 'Motihari', nameHi: 'मोतिहारी', lat: 26.647, lng: 84.9089 },
];

interface CategoryRow {
  slug: string;
  group: string;
  module: string | null;
  icon: string;
  nameEn: string;
  nameHi: string;
  keywords: string;
}
interface CityFile {
  source: string;
  listings: {
    sourceId: string;
    name: string;
    category: string;
    address: string | null;
    areaEn: string | null;
    areaHi: string | null;
    pincode: string | null;
    phone: string | null;
    website: string | null;
    lat: number;
    lng: number;
    confidence: number | null;
    provider: string;
    license: string;
    sourceUpdatedAt: string | null;
    status: 'published' | 'review';
  }[];
}

/**
 * Loads data/directory/*.json. Safe to re-run: records are matched by source id, places that left
 * the source are deleted, and anything staff decided (hidden, or approved from review) stays.
 */
export async function importDirectory(prisma: PrismaClient): Promise<Record<string, number>> {
  // What a kind of place sells or does is searchable too: "atta" finds grocery shops.
  const categories = read<CategoryRow[]>('categories.json').map((c) => {
    const l = DIRECTORY_LINKS[c.slug];
    return l ? { ...c, keywords: `${c.keywords} ${l.offersEn} ${l.offersHi}` } : c;
  });
  const ids = new Map<string, string>();
  for (const [sortOrder, c] of categories.entries()) {
    const data = { ...c, sortOrder };
    const row = await prisma.directoryCategory.upsert({
      where: { slug: c.slug },
      update: data,
      create: data,
    });
    ids.set(c.slug, row.id);
  }
  const bySlug = new Map(categories.map((c) => [c.slug, c]));

  const counts: Record<string, number> = {};
  for (const c of CITIES) {
    const city = await prisma.city.upsert({
      where: { slug: c.slug },
      update: {},
      create: { ...c, state: 'Bihar', isActive: true },
    });
    // One file per source: their licences differ, so the records are never mixed.
    const files = [`${c.slug}.json`, `${c.slug}.osm.json`].map((f) => read<CityFile>(f));
    for (const file of files) {
      const rows = file.listings.map((l) => {
        const cat = bySlug.get(l.category);
        if (!cat) throw new Error(`Unknown category ${l.category} for ${l.name}`);
        return {
          city_id: city.id,
          category_id: ids.get(l.category),
          name: l.name,
          address: l.address,
          area_en: l.areaEn,
          area_hi: l.areaHi,
          pincode: l.pincode,
          phone: l.phone,
          website: l.website,
          lat: l.lat,
          lng: l.lng,
          status: l.status,
          confidence: l.confidence,
          source: file.source,
          source_id: l.sourceId,
          provider: l.provider,
          license: l.license,
          source_updated_at: l.sourceUpdatedAt,
          search_text: searchText(
            l.name,
            l.areaEn,
            l.areaHi,
            l.address,
            l.pincode,
            cat.nameEn,
            cat.nameHi,
            cat.keywords,
          ),
        };
      });
      await prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`
          INSERT INTO directory_listings (city_id, category_id, name, address, area_en, area_hi, pincode,
            phone, website, lat, lng, status, confidence, source, source_id, provider, license,
            source_updated_at, search_text)
          SELECT city_id, category_id, name, address, area_en, area_hi, pincode, phone, website, lat, lng,
            status::"DirectoryStatus", confidence, source, source_id, provider, license,
            source_updated_at, search_text
          FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS r(city_id uuid, category_id uuid,
            name text, address text, area_en text, area_hi text, pincode text, phone text, website text,
            lat numeric, lng numeric, status text, confidence numeric, source text, source_id text,
            provider text, license text, source_updated_at date, search_text text)
          ON CONFLICT (source, source_id) DO UPDATE SET
            city_id = excluded.city_id, category_id = excluded.category_id, name = excluded.name,
            address = excluded.address, area_en = excluded.area_en, area_hi = excluded.area_hi,
            pincode = excluded.pincode, phone = excluded.phone, website = excluded.website,
            lat = excluded.lat, lng = excluded.lng, confidence = excluded.confidence,
            provider = excluded.provider, license = excluded.license,
            source_updated_at = excluded.source_updated_at, search_text = excluded.search_text,
            status = CASE WHEN directory_listings.status = 'hidden'
                          OR directory_listings.reviewed_at IS NOT NULL THEN directory_listings.status
                          ELSE excluded.status END,
            updated_at = now()`;
          await tx.directoryListing.deleteMany({
            where: {
              cityId: city.id,
              source: file.source,
              status: { not: 'hidden' },
              reviewedAt: null,
              sourceId: { notIn: rows.map((r) => r.source_id) },
            },
          });
        },
        { timeout: 60_000 },
      );
    }
    counts[c.slug] = await prisma.directoryListing.count({
      where: { cityId: city.id, status: 'published' },
    });
  }
  return counts;
}

/** CLI: `pnpm --filter @nextzen/api db:directory` */
if (require.main === module) {
  const prisma = new PrismaClient({ datasourceUrl: loadEnv().DATABASE_URL });
  importDirectory(prisma)
    .then((counts) => console.warn('Directory loaded (public listings):', counts))
    .catch((e: unknown) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

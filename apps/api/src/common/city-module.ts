import type { City, Prisma } from '@prisma/client';
import type { ModuleKey } from '@nextzen/shared';

/** The live city, if the module is on there. (A city's own switch beats the default.) */
export async function cityWithModule(
  db: Prisma.TransactionClient,
  slug: string,
  module: ModuleKey,
): Promise<City | null> {
  const city = await db.city.findFirst({ where: { slug, isActive: true } });
  if (!city) return null;
  const flags = await db.featureFlag.findMany({
    where: { module, OR: [{ cityId: city.id }, { cityId: null }] },
  });
  const flag = flags.find((f) => f.cityId === city.id) ?? flags.find((f) => !f.cityId);
  return flag?.enabled ? city : null;
}

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cityWithModule = cityWithModule;
/** The live city, if the module is on there. (A city's own switch beats the default.) */
async function cityWithModule(db, slug, module) {
    const city = await db.city.findFirst({ where: { slug, isActive: true } });
    if (!city)
        return null;
    const flags = await db.featureFlag.findMany({
        where: { module, OR: [{ cityId: city.id }, { cityId: null }] },
    });
    const flag = flags.find((f) => f.cityId === city.id) ?? flags.find((f) => !f.cityId);
    return flag?.enabled ? city : null;
}
//# sourceMappingURL=city-module.js.map
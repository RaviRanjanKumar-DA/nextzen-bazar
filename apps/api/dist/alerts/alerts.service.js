"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AlertsService = void 0;
const common_1 = require("@nestjs/common");
const i18n_1 = require("@nextzen/i18n");
const shared_1 = require("@nextzen/shared");
const web_push_1 = __importDefault(require("web-push"));
const crypto_1 = require("../common/crypto");
const env_1 = require("../config/env");
const prisma_service_1 = require("../prisma/prisma.service");
const whatsapp_service_1 = require("../whatsapp/whatsapp.service");
const push_1 = require("./push");
const SEND_MS = 4_000;
const CLEAN_MS = 6 * 3_600_000;
const KEEP_MS = 90 * 86_400_000;
const LATE_MS = 6 * 3_600_000; // after a long stop, old news is not pushed any more
const MAX_DEVICES = 10;
/** Other kinds of messages, and very old ones, share the table. */
const OURS = { channel: 'in_app', event: { in: [...shared_1.ALERT_EVENTS] } };
const VAPID = { integration: 'webpush', key: 'vapid' };
/**
 * Tells people what happened. `add` writes the alert in the same transaction as the change
 * itself, so there is never one without the other; a short loop then pushes it to their phones.
 */
let AlertsService = class AlertsService {
    prisma;
    push;
    env;
    whatsapp;
    log = new common_1.Logger('Alerts');
    timers = [];
    keys;
    constructor(prisma, push, env, whatsapp) {
        this.prisma = prisma;
        this.push = push;
        this.env = env;
        this.whatsapp = whatsapp;
    }
    onModuleInit() {
        if (this.env.NODE_ENV === 'test')
            return; // tests call send() themselves
        let busy = false;
        const loop = async () => {
            if (busy)
                return;
            busy = true;
            try {
                while (await this.send())
                    ;
            }
            catch (e) {
                this.log.error(e);
            }
            finally {
                busy = false;
            }
        };
        this.timers.push(setInterval(() => void loop(), SEND_MS), setInterval(() => void this.clean().catch((e) => this.log.error(e)), CLEAN_MS));
        for (const t of this.timers)
            t.unref();
    }
    onModuleDestroy() {
        for (const t of this.timers)
            clearInterval(t);
    }
    /** `by`: who did it. Nobody is told about their own action. */
    async add(tx, event, to, data) {
        const users = [...new Set([to].flat())].filter((id) => id !== data.by);
        if (!users.length)
            return;
        const { path, vars = {} } = data;
        await tx.notification.createMany({
            data: users.map((userId) => ({
                userId,
                channel: 'in_app',
                event,
                body: (0, i18n_1.createTranslator)('en')(`alerts.${event}`, vars),
                data: { vars, path },
            })),
        });
    }
    /** Everybody whose role gives this permission. */
    async staff(tx, permission) {
        const rows = await tx.userRole.findMany({
            where: { role: { permissions: { some: { permission: { key: permission } } } } },
            select: { userId: true },
        });
        return rows.map((r) => r.userId);
    }
    // ─── The list on the site ───
    async list(userId, q) {
        const where = { userId, ...OURS };
        const [total, rows] = await Promise.all([
            this.prisma.notification.count({ where }),
            this.prisma.notification.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
        ]);
        const items = rows.map((n) => ({
            id: n.id,
            event: n.event,
            ...n.data,
            createdAt: n.createdAt.toISOString(),
            isNew: !n.readAt,
        }));
        return { items, total, page: q.page, pageSize: q.pageSize };
    }
    async unread(userId) {
        const where = { userId, ...OURS, readAt: null };
        return { count: await this.prisma.notification.count({ where }) };
    }
    async markRead(userId) {
        await this.prisma.notification.updateMany({
            where: { userId, readAt: null },
            data: { readAt: new Date() },
        });
        return { count: 0 };
    }
    // ─── Phones and computers ───
    /** One key pair for the whole site, made on first use, so nobody has to set anything up. */
    vapid() {
        this.keys ??= (async () => {
            const find = () => this.prisma.integrationSetting.findUnique({ where: { integration_key: VAPID } });
            if (!(await find()))
                await this.prisma.integrationSetting.createMany({
                    data: {
                        ...VAPID,
                        valueEnc: (0, crypto_1.encryptSecret)(JSON.stringify(web_push_1.default.generateVAPIDKeys()), this.env.ENCRYPTION_KEY),
                    },
                    skipDuplicates: true, // another server was faster
                });
            const { valueEnc } = (await find());
            return JSON.parse((0, crypto_1.decryptSecret)(valueEnc, this.env.ENCRYPTION_KEY));
        })().catch((e) => {
            this.keys = undefined;
            throw e;
        });
        return this.keys;
    }
    async publicKey() {
        return { key: (await this.vapid()).publicKey };
    }
    /** The same browser may belong to another person now: the last login gets the alerts. */
    async addDevice(userId, sessionId, d) {
        const data = {
            userId,
            platform: 'web',
            pushKeys: d.keys,
            locale: d.locale,
            sessionId: sessionId ?? null,
            lastSeenAt: new Date(),
        };
        await this.prisma.device.upsert({
            where: { pushToken: d.endpoint },
            update: data,
            create: { ...data, pushToken: d.endpoint },
        });
        const old = await this.prisma.device.findMany({
            where: { userId, pushToken: { not: null } },
            orderBy: { lastSeenAt: 'desc' },
            skip: MAX_DEVICES,
            select: { id: true },
        });
        if (old.length)
            await this.prisma.device.deleteMany({ where: { id: { in: old.map((x) => x.id) } } });
        return { ok: true };
    }
    async removeDevice(userId, endpoint) {
        await this.prisma.device.deleteMany({ where: { userId, pushToken: endpoint } });
        return { ok: true };
    }
    /**
     * Pushes a batch and says if there may be more. Each alert is claimed before it is sent: after
     * a crash one push may be missing (it is still in the list), but none comes twice.
     */
    async send() {
        const size = 50;
        const batch = await this.prisma.$queryRaw `
      UPDATE notifications SET status = 'done', sent_at = now()
      WHERE id IN (
        SELECT id FROM notifications WHERE status = 'pending' AND channel = 'in_app'
        ORDER BY created_at LIMIT ${size} FOR UPDATE SKIP LOCKED
      ) RETURNING id`;
        if (!batch.length)
            return false;
        const alerts = await this.prisma.notification.findMany({
            where: {
                ...OURS,
                id: { in: batch.map((b) => b.id) },
                createdAt: { gt: new Date(Date.now() - LATE_MS) },
            },
        });
        const devices = await this.prisma.device.findMany({
            where: {
                userId: { in: alerts.map((a) => a.userId) },
                platform: 'web',
                pushToken: { not: null },
            },
        });
        // Logged out there, or removed from "where you're logged in": no more alerts on it.
        const live = await this.prisma.refreshToken.findMany({
            where: {
                familyId: { in: devices.flatMap((d) => d.sessionId ?? []) },
                revokedAt: null,
                expiresAt: { gt: new Date() },
            },
            select: { familyId: true, userId: true },
        });
        const jobs = alerts.flatMap((a) => devices
            .filter((d) => d.userId === a.userId &&
            live.some((s) => s.familyId === d.sessionId && s.userId === d.userId))
            .map((d) => ({ a, d })));
        if (jobs.length) {
            const keys = await this.vapid();
            const site = this.env.WEB_URL.startsWith('https:') ? this.env.WEB_URL : 'https://example.com';
            const one = async ({ a, d }) => {
                const { vars, path } = a.data;
                const title = (0, i18n_1.createTranslator)(d.locale)(`alerts.${a.event}`, vars);
                const to = { endpoint: d.pushToken, keys: d.pushKeys };
                const result = await this.push(to, { id: a.id, title, path }, keys, site);
                if (result === 'gone')
                    await this.prisma.device.deleteMany({ where: { id: d.id } });
            };
            for (let i = 0; i < jobs.length; i += 20)
                await Promise.all(jobs.slice(i, i + 20).map(one));
        }
        await this.whatsapp.sendAlerts(alerts.map((a) => ({ userId: a.userId, event: a.event, vars: a.data.vars })));
        return batch.length === size;
    }
    async clean() {
        await this.prisma.notification.deleteMany({
            where: { createdAt: { lt: new Date(Date.now() - KEEP_MS) } },
        });
    }
};
exports.AlertsService = AlertsService;
exports.AlertsService = AlertsService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)(push_1.PUSH_SENDER)),
    __param(2, (0, common_1.Inject)(env_1.ENV)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, Function, Object, whatsapp_service_1.WhatsappService])
], AlertsService);
//# sourceMappingURL=alerts.service.js.map
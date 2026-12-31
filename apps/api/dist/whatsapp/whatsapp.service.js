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
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsappService = void 0;
exports.alertTemplate = alertTemplate;
const common_1 = require("@nestjs/common");
const i18n_1 = require("@nextzen/i18n");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const crypto_1 = require("../common/crypto");
const env_1 = require("../config/env");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const API = 'https://graph.facebook.com/v24.0';
const KEY = 'whatsapp';
const TOKEN = { integration: 'whatsapp', key: 'token' };
const LOCALES = ['hi', 'en'];
const NAMES = ['login_code', ...shared_1.WHATSAPP_EVENTS];
/** Approval takes Meta minutes to a day; until all is decided we look again this often. */
const CHECK_MS = 5 * 60_000;
const metaName = (n) => `nz_${n}`;
const stateKey = (n, l) => `${metaName(n)}:${l}`;
/** Meta wants {{1}}, {{2}}…, and no text that starts or ends with one. */
function alertTemplate(event, locale) {
    const names = [];
    const text = i18n_1.messages[locale].alerts[event].replace(/\{\{(\w+)\}\}/g, (_, n) => {
        names.push(n);
        return `{{${names.length}}}`;
    });
    return { names, text: `NextZen Bazar: ${text}\n${i18n_1.messages[locale].whatsapp.more}` };
}
/** Sends login codes and important news through Meta's WhatsApp Cloud API. */
let WhatsappService = class WhatsappService {
    env;
    redis;
    prisma;
    audit;
    log = new common_1.Logger('WhatsApp');
    /** Tests put a stand-in for Meta here. */
    http = (...a) => fetch(...a);
    constructor(env, redis, prisma, audit) {
        this.env = env;
        this.redis = redis;
        this.prisma = prisma;
        this.audit = audit;
    }
    // ─── Settings (admin) ───
    async status(fresh = false) {
        let s = await this.settings();
        const live = await this.live(s);
        if (live && (fresh || this.stale(live)))
            s = await this.check(live);
        const key = await this.prisma.integrationSetting.findUnique({
            where: { integration_key: TOKEN },
        });
        return {
            phoneNumberId: s.phoneNumberId ?? '',
            businessAccountId: s.businessAccountId ?? '',
            tokenLast4: key?.last4 ?? null,
            codes: !!s.codes,
            alerts: !!s.alerts,
            templates: NAMES.flatMap((name) => LOCALES.map((locale) => ({
                name,
                locale,
                state: s.states?.[stateKey(name, locale)] ?? 'missing',
            }))),
            codesReady: !!key && !!s.codes && !!this.approved(s, 'login_code', 'hi'),
            problem: s.problem ?? null,
        };
    }
    async update(actorId, b) {
        const before = await this.settings();
        const saved = await this.prisma.integrationSetting.count({ where: TOKEN });
        if (!b.token && !saved)
            throw new common_1.BadRequestException('Paste the access token too');
        const other = before.businessAccountId !== b.businessAccountId;
        const { token, ...plain } = b;
        // Texts belong to the business account: with another one everything starts again.
        const next = {
            ...plain,
            states: other ? {} : before.states,
            checkedAt: 0,
            problem: null,
        };
        await this.prisma.$transaction(async (tx) => {
            if (token) {
                const data = {
                    valueEnc: (0, crypto_1.encryptSecret)(token, this.env.ENCRYPTION_KEY),
                    last4: (0, crypto_1.last4)(token),
                    updatedBy: actorId,
                };
                await tx.integrationSetting.upsert({
                    where: { integration_key: TOKEN },
                    update: data,
                    create: { ...TOKEN, ...data },
                });
            }
            await this.save(next, tx);
            const { phoneNumberId, businessAccountId, codes, alerts } = before;
            await this.audit.record({
                action: 'settings.whatsapp.update',
                entityType: 'setting',
                entityId: KEY,
                before: { phoneNumberId, businessAccountId, codes, alerts },
                after: { ...plain, ...(token ? { tokenChanged: true, last4: (0, crypto_1.last4)(token) } : {}) },
            }, tx);
        });
        return this.status(true);
    }
    /** Sends every text that Meta does not have yet (or refused) for approval. */
    async makeTemplates() {
        const start = await this.live(await this.settings());
        if (!start)
            throw new common_1.BadRequestException('Connect WhatsApp first');
        const s = await this.check(start);
        if (s.problem)
            return this.status();
        const live = { ...s, token: start.token };
        const old = await this.texts(live);
        let problem = null;
        for (const name of NAMES)
            for (const locale of LOCALES) {
                const now = s.states?.[stateKey(name, locale)];
                if (now === 'approved' || now === 'pending')
                    continue;
                const text = this.template(name, locale);
                const refused = old.find((x) => x.name === metaName(name) && x.language === locale);
                try {
                    if (refused)
                        await this.call(live, refused.id, text);
                    else
                        await this.call(live, `${live.businessAccountId}/message_templates`, {
                            name: metaName(name),
                            language: locale,
                            ...text,
                        });
                }
                catch (e) {
                    problem ??= e.message;
                }
            }
        const after = await this.check(live);
        if (problem && !after.problem)
            await this.save({ ...after, problem });
        return this.status();
    }
    async test(userId) {
        const live = await this.live(await this.settings());
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
        if (!live)
            throw new common_1.BadRequestException('Connect WhatsApp first');
        if (!user.phone)
            throw new common_1.BadRequestException('Your account has no mobile number');
        const locale = this.approved(live, 'login_code', user.locale);
        if (!locale)
            throw new common_1.BadRequestException('Meta has not approved the login code text yet');
        try {
            await this.sendCodeWith(live, user.phone, '123456', locale);
        }
        catch (e) {
            throw new common_1.BadGatewayException(e.message);
        }
        return { phone: user.phone };
    }
    // ─── Sending ───
    /** Can login codes go out now? */
    async codesReady() {
        const s = await this.settings();
        const live = s.codes ? await this.live(s) : null;
        if (!live)
            return false;
        if (this.approved(live, 'login_code', 'hi'))
            return true;
        return this.stale(live) && !!this.approved(await this.check(live), 'login_code', 'hi');
    }
    async sendCode(phone, code, locale) {
        const live = await this.live(await this.settings());
        const l = live && this.approved(live, 'login_code', locale);
        if (!live || !l)
            throw new Error('WhatsApp is not ready');
        await this.sendCodeWith(live, phone, code, l);
    }
    /** Never throws: the alert is already in the person's list. */
    async sendAlerts(list) {
        const wanted = list.filter((a) => shared_1.WHATSAPP_EVENTS.includes(a.event));
        if (!wanted.length)
            return;
        let s = await this.settings();
        let live = s.alerts ? await this.live(s) : null;
        if (!live)
            return;
        if (this.stale(live)) {
            s = await this.check(live);
            live = { ...s, token: live.token };
        }
        const users = await this.prisma.user.findMany({
            where: {
                id: { in: wanted.map((a) => a.userId) },
                whatsappAlerts: true,
                status: 'active',
                phoneVerifiedAt: { not: null },
            },
            select: { id: true, phone: true, locale: true },
        });
        for (const a of wanted) {
            const u = users.find((x) => x.id === a.userId);
            const event = a.event;
            const locale = u?.phone && this.approved(live, event, u.locale);
            if (!u?.phone || !locale)
                continue;
            const params = alertTemplate(event, locale).names.map((n) => a.vars[n] ?? '-');
            await this.send(live, u.phone, event, locale, [body(params)]).catch((e) => this.log.warn(`${event}: ${e.message}`));
        }
    }
    sendCodeWith(live, phone, code, locale) {
        // Meta wants the code twice: in the text and in the "copy code" button.
        return this.send(live, phone, 'login_code', locale, [
            body([code]),
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
        ]);
    }
    async send(live, phone, name, locale, components) {
        await this.call(live, `${live.phoneNumberId}/messages`, {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: phone.replace(/\D/g, ''),
            type: 'template',
            template: { name: metaName(name), language: { code: locale }, components },
        });
    }
    // ─── Meta ───
    template(name, locale) {
        if (name === 'login_code')
            return {
                category: 'AUTHENTICATION',
                components: [
                    { type: 'BODY', add_security_recommendation: true },
                    { type: 'FOOTER', code_expiration_minutes: Math.ceil(this.env.OTP_TTL_SECONDS / 60) },
                    { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE' }] },
                ],
            };
        const { names, text } = alertTemplate(name, locale);
        const sample = names.map((n) => (n === 'amount' ? '₹549' : 'NZ100001'));
        return {
            category: 'UTILITY',
            components: [{ type: 'BODY', text, example: { body_text: [sample] } }],
        };
    }
    async texts(live) {
        const r = await this.call(live, `${live.businessAccountId}/message_templates?fields=name,language,status&limit=250`);
        return r.data ?? [];
    }
    /** Asks Meta which texts are approved, and remembers it. */
    async check(live) {
        const states = {};
        let problem = null;
        try {
            for (const t of await this.texts(live))
                states[`${t.name}:${t.language}`] =
                    t.status === 'APPROVED'
                        ? 'approved'
                        : ['PENDING', 'IN_APPEAL'].includes(t.status)
                            ? 'pending'
                            : 'rejected';
        }
        catch (e) {
            problem = e.message;
        }
        // Read again: somebody may have saved the page meanwhile.
        const now = await this.settings();
        if (now.businessAccountId !== live.businessAccountId)
            return now;
        const next = {
            ...now,
            states: problem ? now.states : states,
            checkedAt: Date.now(),
            problem,
        };
        await this.save(next);
        return next;
    }
    async call(live, path, send) {
        const res = await this.http(`${API}/${path}`, {
            method: send ? 'POST' : 'GET',
            headers: { authorization: `Bearer ${live.token}`, 'content-type': 'application/json' },
            body: send && JSON.stringify(send),
            signal: AbortSignal.timeout(10_000),
        }).catch((e) => {
            throw new Error(`Meta could not be reached (${e.name})`);
        });
        const json = (await res.json().catch(() => ({})));
        if (!res.ok || json.error) {
            const { message, error_user_msg, code } = json.error ?? {};
            throw new Error(`${error_user_msg ?? message ?? 'no details'} (${code ?? res.status})`);
        }
        return json;
    }
    // ─── Helpers ───
    /** The language in which this text may be sent: the wanted one, else the other. */
    approved(s, name, want) {
        return [want, ...LOCALES].find((l) => s.states?.[stateKey(name, l)] === 'approved');
    }
    stale(s) {
        const open = NAMES.some((n) => LOCALES.some((l) => s.states?.[stateKey(n, l)] !== 'approved'));
        return open && Date.now() - (s.checkedAt ?? 0) > CHECK_MS;
    }
    async settings() {
        const row = await this.prisma.appSetting.findUnique({ where: { key: KEY } });
        return (row?.value ?? {});
    }
    async live(s) {
        if (!s.phoneNumberId || !s.businessAccountId)
            return null;
        const row = await this.prisma.integrationSetting.findUnique({
            where: { integration_key: TOKEN },
        });
        return row && { ...s, token: (0, crypto_1.decryptSecret)(row.valueEnc, this.env.ENCRYPTION_KEY) };
    }
    async save(s, tx = this.prisma) {
        const value = s;
        await tx.appSetting.upsert({
            where: { key: KEY },
            update: { value },
            create: { key: KEY, value },
        });
        await this.redis.del('site:info'); // the login page shows how codes are sent
    }
};
exports.WhatsappService = WhatsappService;
exports.WhatsappService = WhatsappService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(env_1.ENV)),
    __param(1, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [Object, Function, prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], WhatsappService);
const body = (values) => ({
    type: 'body',
    parameters: values.map((text) => ({ type: 'text', text })),
});
//# sourceMappingURL=whatsapp.service.js.map
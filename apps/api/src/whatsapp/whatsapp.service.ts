import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { messages, type Locale } from '@nextzen/i18n';
import {
  WHATSAPP_EVENTS,
  type TemplateState,
  type WhatsappEvent,
  type WhatsappStatus,
  type WhatsappUpdate,
} from '@nextzen/shared';
import type Redis from 'ioredis';
import { AuditService } from '../audit/audit.service';
import { decryptSecret, encryptSecret, last4 } from '../common/crypto';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';

const API = 'https://graph.facebook.com/v24.0';
const KEY = 'whatsapp';
const TOKEN = { integration: 'whatsapp', key: 'token' };
const LOCALES: Locale[] = ['hi', 'en'];
const NAMES = ['login_code', ...WHATSAPP_EVENTS] as const;
type Name = (typeof NAMES)[number];
/** Approval takes Meta minutes to a day; until all is decided we look again this often. */
const CHECK_MS = 5 * 60_000;

interface Settings {
  phoneNumberId?: string;
  businessAccountId?: string;
  codes?: boolean;
  alerts?: boolean;
  states?: Record<string, TemplateState>; // "nz_login_code:hi"
  checkedAt?: number;
  problem?: string | null;
}
interface Live extends Settings {
  token: string;
}
interface MetaError {
  error?: { message?: string; error_user_msg?: string; code?: number };
}
const metaName = (n: Name) => `nz_${n}`;
const stateKey = (n: Name, l: Locale) => `${metaName(n)}:${l}`;

/** Meta wants {{1}}, {{2}}…, and no text that starts or ends with one. */
export function alertTemplate(event: WhatsappEvent, locale: Locale) {
  const names: string[] = [];
  const text = messages[locale].alerts[event].replace(/\{\{(\w+)\}\}/g, (_, n: string) => {
    names.push(n);
    return `{{${names.length}}}`;
  });
  return { names, text: `NextZen Bazar: ${text}\n${messages[locale].whatsapp.more}` };
}

/** Sends login codes and important news through Meta's WhatsApp Cloud API. */
@Injectable()
export class WhatsappService {
  private readonly log = new Logger('WhatsApp');
  /** Tests put a stand-in for Meta here. */
  http: typeof fetch = (...a) => fetch(...a);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ─── Settings (admin) ───

  async status(fresh = false): Promise<WhatsappStatus> {
    let s = await this.settings();
    const live = await this.live(s);
    if (live && (fresh || this.stale(live))) s = await this.check(live);
    const key = await this.prisma.integrationSetting.findUnique({
      where: { integration_key: TOKEN },
    });
    return {
      phoneNumberId: s.phoneNumberId ?? '',
      businessAccountId: s.businessAccountId ?? '',
      tokenLast4: key?.last4 ?? null,
      codes: !!s.codes,
      alerts: !!s.alerts,
      templates: NAMES.flatMap((name) =>
        LOCALES.map((locale) => ({
          name,
          locale,
          state: s.states?.[stateKey(name, locale)] ?? 'missing',
        })),
      ),
      codesReady: !!key && !!s.codes && !!this.approved(s, 'login_code', 'hi'),
      problem: s.problem ?? null,
    };
  }

  async update(actorId: string, b: WhatsappUpdate): Promise<WhatsappStatus> {
    const before = await this.settings();
    const saved = await this.prisma.integrationSetting.count({ where: TOKEN });
    if (!b.token && !saved) throw new BadRequestException('Paste the access token too');
    const other = before.businessAccountId !== b.businessAccountId;
    const { token, ...plain } = b;
    // Texts belong to the business account: with another one everything starts again.
    const next: Settings = {
      ...plain,
      states: other ? {} : before.states,
      checkedAt: 0,
      problem: null,
    };
    await this.prisma.$transaction(async (tx) => {
      if (token) {
        const data = {
          valueEnc: encryptSecret(token, this.env.ENCRYPTION_KEY),
          last4: last4(token),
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
      await this.audit.record(
        {
          action: 'settings.whatsapp.update',
          entityType: 'setting',
          entityId: KEY,
          before: { phoneNumberId, businessAccountId, codes, alerts },
          after: { ...plain, ...(token ? { tokenChanged: true, last4: last4(token) } : {}) },
        },
        tx,
      );
    });
    return this.status(true);
  }

  /** Sends every text that Meta does not have yet (or refused) for approval. */
  async makeTemplates(): Promise<WhatsappStatus> {
    const start = await this.live(await this.settings());
    if (!start) throw new BadRequestException('Connect WhatsApp first');
    const s = await this.check(start);
    if (s.problem) return this.status();
    const live = { ...s, token: start.token };
    const old = await this.texts(live);
    let problem: string | null = null;
    for (const name of NAMES)
      for (const locale of LOCALES) {
        const now = s.states?.[stateKey(name, locale)];
        if (now === 'approved' || now === 'pending') continue;
        const text = this.template(name, locale);
        const refused = old.find((x) => x.name === metaName(name) && x.language === locale);
        try {
          if (refused) await this.call(live, refused.id, text);
          else
            await this.call(live, `${live.businessAccountId}/message_templates`, {
              name: metaName(name),
              language: locale,
              ...text,
            });
        } catch (e) {
          problem ??= (e as Error).message;
        }
      }
    const after = await this.check(live);
    if (problem && !after.problem) await this.save({ ...after, problem });
    return this.status();
  }

  async test(userId: string): Promise<{ phone: string }> {
    const live = await this.live(await this.settings());
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!live) throw new BadRequestException('Connect WhatsApp first');
    if (!user.phone) throw new BadRequestException('Your account has no mobile number');
    const locale = this.approved(live, 'login_code', user.locale);
    if (!locale) throw new BadRequestException('Meta has not approved the login code text yet');
    try {
      await this.sendCodeWith(live, user.phone, '123456', locale);
    } catch (e) {
      throw new BadGatewayException((e as Error).message);
    }
    return { phone: user.phone };
  }

  // ─── Sending ───

  /** Can login codes go out now? */
  async codesReady(): Promise<boolean> {
    const s = await this.settings();
    const live = s.codes ? await this.live(s) : null;
    if (!live) return false;
    if (this.approved(live, 'login_code', 'hi')) return true;
    return this.stale(live) && !!this.approved(await this.check(live), 'login_code', 'hi');
  }

  async sendCode(phone: string, code: string, locale: Locale): Promise<void> {
    const live = await this.live(await this.settings());
    const l = live && this.approved(live, 'login_code', locale);
    if (!live || !l) throw new Error('WhatsApp is not ready');
    await this.sendCodeWith(live, phone, code, l);
  }

  /** Never throws: the alert is already in the person's list. */
  async sendAlerts(
    list: { userId: string; event: string; vars: Record<string, string> }[],
  ): Promise<void> {
    const wanted = list.filter((a) => (WHATSAPP_EVENTS as readonly string[]).includes(a.event));
    if (!wanted.length) return;
    let s = await this.settings();
    let live = s.alerts ? await this.live(s) : null;
    if (!live) return;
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
      const event = a.event as WhatsappEvent;
      const locale = u?.phone && this.approved(live, event, u.locale);
      if (!u?.phone || !locale) continue;
      const params = alertTemplate(event, locale).names.map((n) => a.vars[n] ?? '-');
      await this.send(live, u.phone, event, locale, [body(params)]).catch((e: unknown) =>
        this.log.warn(`${event}: ${(e as Error).message}`),
      );
    }
  }

  private sendCodeWith(live: Live, phone: string, code: string, locale: Locale): Promise<void> {
    // Meta wants the code twice: in the text and in the "copy code" button.
    return this.send(live, phone, 'login_code', locale, [
      body([code]),
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
    ]);
  }

  private async send(live: Live, phone: string, name: Name, locale: Locale, components: object[]) {
    await this.call(live, `${live.phoneNumberId}/messages`, {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone.replace(/\D/g, ''),
      type: 'template',
      template: { name: metaName(name), language: { code: locale }, components },
    });
  }

  // ─── Meta ───

  private template(name: Name, locale: Locale): object {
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

  private async texts(live: Live) {
    const r = await this.call<{
      data?: { id: string; name: string; language: string; status: string }[];
    }>(live, `${live.businessAccountId}/message_templates?fields=name,language,status&limit=250`);
    return r.data ?? [];
  }

  /** Asks Meta which texts are approved, and remembers it. */
  private async check(live: Live): Promise<Settings> {
    const states: Record<string, TemplateState> = {};
    let problem: string | null = null;
    try {
      for (const t of await this.texts(live))
        states[`${t.name}:${t.language}`] =
          t.status === 'APPROVED'
            ? 'approved'
            : ['PENDING', 'IN_APPEAL'].includes(t.status)
              ? 'pending'
              : 'rejected';
    } catch (e) {
      problem = (e as Error).message;
    }
    // Read again: somebody may have saved the page meanwhile.
    const now = await this.settings();
    if (now.businessAccountId !== live.businessAccountId) return now;
    const next: Settings = {
      ...now,
      states: problem ? now.states : states,
      checkedAt: Date.now(),
      problem,
    };
    await this.save(next);
    return next;
  }

  private async call<T>(live: Live, path: string, send?: object): Promise<T> {
    const res = await this.http(`${API}/${path}`, {
      method: send ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${live.token}`, 'content-type': 'application/json' },
      body: send && JSON.stringify(send),
      signal: AbortSignal.timeout(10_000),
    }).catch((e: unknown) => {
      throw new Error(`Meta could not be reached (${(e as Error).name})`);
    });
    const json = (await res.json().catch(() => ({}))) as T & MetaError;
    if (!res.ok || json.error) {
      const { message, error_user_msg, code } = json.error ?? {};
      throw new Error(`${error_user_msg ?? message ?? 'no details'} (${code ?? res.status})`);
    }
    return json;
  }

  // ─── Helpers ───

  /** The language in which this text may be sent: the wanted one, else the other. */
  private approved(s: Settings, name: Name, want: Locale): Locale | undefined {
    return [want, ...LOCALES].find((l) => s.states?.[stateKey(name, l)] === 'approved');
  }

  private stale(s: Settings): boolean {
    const open = NAMES.some((n) => LOCALES.some((l) => s.states?.[stateKey(n, l)] !== 'approved'));
    return open && Date.now() - (s.checkedAt ?? 0) > CHECK_MS;
  }

  private async settings(): Promise<Settings> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: KEY } });
    return (row?.value ?? {}) as Settings;
  }

  private async live(s: Settings): Promise<Live | null> {
    if (!s.phoneNumberId || !s.businessAccountId) return null;
    const row = await this.prisma.integrationSetting.findUnique({
      where: { integration_key: TOKEN },
    });
    return row && { ...s, token: decryptSecret(row.valueEnc, this.env.ENCRYPTION_KEY) };
  }

  private async save(s: Settings, tx: Prisma.TransactionClient = this.prisma): Promise<void> {
    const value = s as Prisma.InputJsonValue;
    await tx.appSetting.upsert({
      where: { key: KEY },
      update: { value },
      create: { key: KEY, value },
    });
    await this.redis.del('site:info'); // the login page shows how codes are sent
  }
}

const body = (values: string[]) => ({
  type: 'body',
  parameters: values.map((text) => ({ type: 'text', text })),
});

import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createTranslator } from '@nextzen/i18n';
import {
  ALERT_EVENTS,
  type AlertEvent,
  type AlertView,
  type Paged,
  type PushDevice,
} from '@nextzen/shared';
import webpush from 'web-push';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { PUSH_SENDER, type PushKeys, type PushSender, type PushTarget } from './push';

type Tx = Prisma.TransactionClient;
type Data = { vars: Record<string, string>; path: string };
const SEND_MS = 4_000;
const CLEAN_MS = 6 * 3_600_000;
const KEEP_MS = 90 * 86_400_000;
const LATE_MS = 6 * 3_600_000; // after a long stop, old news is not pushed any more
const MAX_DEVICES = 10;
/** Other kinds of messages, and very old ones, share the table. */
const OURS = { channel: 'in_app' as const, event: { in: [...ALERT_EVENTS] } };
const VAPID = { integration: 'webpush', key: 'vapid' };

/**
 * Tells people what happened. `add` writes the alert in the same transaction as the change
 * itself, so there is never one without the other; a short loop then pushes it to their phones.
 */
@Injectable()
export class AlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Alerts');
  private readonly timers: NodeJS.Timeout[] = [];
  private keys?: Promise<PushKeys>;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUSH_SENDER) private readonly push: PushSender,
    @Inject(ENV) private readonly env: Env,
    private readonly whatsapp: WhatsappService,
  ) {}

  onModuleInit(): void {
    if (this.env.NODE_ENV === 'test') return; // tests call send() themselves
    let busy = false;
    const loop = async () => {
      if (busy) return;
      busy = true;
      try {
        while (await this.send());
      } catch (e) {
        this.log.error(e);
      } finally {
        busy = false;
      }
    };
    this.timers.push(
      setInterval(() => void loop(), SEND_MS),
      setInterval(() => void this.clean().catch((e: unknown) => this.log.error(e)), CLEAN_MS),
    );
    for (const t of this.timers) t.unref();
  }

  onModuleDestroy(): void {
    for (const t of this.timers) clearInterval(t);
  }

  /** `by`: who did it. Nobody is told about their own action. */
  async add(
    tx: Tx,
    event: AlertEvent,
    to: string | string[],
    data: { path: string; vars?: Record<string, string>; by?: string | null },
  ): Promise<void> {
    const users = [...new Set([to].flat())].filter((id) => id !== data.by);
    if (!users.length) return;
    const { path, vars = {} } = data;
    await tx.notification.createMany({
      data: users.map((userId) => ({
        userId,
        channel: 'in_app' as const,
        event,
        body: createTranslator('en')(`alerts.${event}`, vars),
        data: { vars, path },
      })),
    });
  }

  /** Everybody whose role gives this permission. */
  async staff(tx: Tx, permission: string): Promise<string[]> {
    const rows = await tx.userRole.findMany({
      where: { role: { permissions: { some: { permission: { key: permission } } } } },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  // ─── The list on the site ───

  async list(userId: string, q: { page: number; pageSize: number }): Promise<Paged<AlertView>> {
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
      event: n.event as AlertEvent,
      ...(n.data as Data),
      createdAt: n.createdAt.toISOString(),
      isNew: !n.readAt,
    }));
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async unread(userId: string): Promise<{ count: number }> {
    const where = { userId, ...OURS, readAt: null };
    return { count: await this.prisma.notification.count({ where }) };
  }

  async markRead(userId: string): Promise<{ count: number }> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { count: 0 };
  }

  // ─── Phones and computers ───

  /** One key pair for the whole site, made on first use, so nobody has to set anything up. */
  private vapid(): Promise<PushKeys> {
    this.keys ??= (async () => {
      const find = () =>
        this.prisma.integrationSetting.findUnique({ where: { integration_key: VAPID } });
      if (!(await find()))
        await this.prisma.integrationSetting.createMany({
          data: {
            ...VAPID,
            valueEnc: encryptSecret(
              JSON.stringify(webpush.generateVAPIDKeys()),
              this.env.ENCRYPTION_KEY,
            ),
          },
          skipDuplicates: true, // another server was faster
        });
      const { valueEnc } = (await find())!;
      return JSON.parse(decryptSecret(valueEnc, this.env.ENCRYPTION_KEY)) as PushKeys;
    })().catch((e: unknown) => {
      this.keys = undefined;
      throw e;
    });
    return this.keys;
  }

  async publicKey(): Promise<{ key: string }> {
    return { key: (await this.vapid()).publicKey };
  }

  /** The same browser may belong to another person now: the last login gets the alerts. */
  async addDevice(userId: string, sessionId: string | undefined, d: PushDevice) {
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

  async removeDevice(userId: string, endpoint: string) {
    await this.prisma.device.deleteMany({ where: { userId, pushToken: endpoint } });
    return { ok: true };
  }

  /**
   * Pushes a batch and says if there may be more. Each alert is claimed before it is sent: after
   * a crash one push may be missing (it is still in the list), but none comes twice.
   */
  async send(): Promise<boolean> {
    const size = 50;
    const batch = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE notifications SET status = 'done', sent_at = now()
      WHERE id IN (
        SELECT id FROM notifications WHERE status = 'pending' AND channel = 'in_app'
        ORDER BY created_at LIMIT ${size} FOR UPDATE SKIP LOCKED
      ) RETURNING id`;
    if (!batch.length) return false;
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
    const jobs = alerts.flatMap((a) =>
      devices
        .filter(
          (d) =>
            d.userId === a.userId &&
            live.some((s) => s.familyId === d.sessionId && s.userId === d.userId),
        )
        .map((d) => ({ a, d })),
    );
    if (jobs.length) {
      const keys = await this.vapid();
      const site = this.env.WEB_URL.startsWith('https:') ? this.env.WEB_URL : 'https://example.com';
      const one = async ({ a, d }: (typeof jobs)[number]) => {
        const { vars, path } = a.data as Data;
        const title = createTranslator(d.locale)(`alerts.${a.event as AlertEvent}`, vars);
        const to = { endpoint: d.pushToken!, keys: d.pushKeys as PushTarget['keys'] };
        const result = await this.push(to, { id: a.id, title, path }, keys, site);
        if (result === 'gone') await this.prisma.device.deleteMany({ where: { id: d.id } });
      };
      for (let i = 0; i < jobs.length; i += 20) await Promise.all(jobs.slice(i, i + 20).map(one));
    }
    await this.whatsapp.sendAlerts(
      alerts.map((a) => ({ userId: a.userId, event: a.event, vars: (a.data as Data).vars })),
    );
    return batch.length === size;
  }

  private async clean(): Promise<void> {
    await this.prisma.notification.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - KEEP_MS) } },
    });
  }
}

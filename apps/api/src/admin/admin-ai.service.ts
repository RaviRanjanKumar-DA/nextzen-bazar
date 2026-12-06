import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  AI_PROVIDERS,
  type AiProviderId,
  type AiProviderStatus,
  type AiProviderUpdate,
} from '@nextzen/shared';
import { AuditService } from '../audit/audit.service';
import { decryptSecret, encryptSecret, last4 } from '../common/crypto';
import { loadEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

const SETTINGS_KEY = 'ai.providers';
const integration = (id: AiProviderId) => `ai:${id}`;
type ProviderConfig = { enabled?: boolean; model?: string; baseUrl?: string; label?: string };

/**
 * AI provider keys. Keys are AES-256-GCM encrypted in integration_settings and never returned;
 * the screen only sees "has key" + last 4 characters. The AI Gateway (Steps 15–17) reads them
 * through credentials().
 */
@Injectable()
export class AdminAiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<AiProviderStatus[]> {
    const [keys, cfg] = await Promise.all([
      this.prisma.integrationSetting.findMany({
        where: { integration: { startsWith: 'ai:' }, key: 'api_key' },
      }),
      this.config(),
    ]);
    return AI_PROVIDERS.map((p) => {
      const k = keys.find((x) => x.integration === integration(p.id));
      const c = cfg[p.id] ?? {};
      return {
        id: p.id,
        name: p.name,
        hasKey: Boolean(k),
        last4: k?.last4 ?? null,
        enabled: Boolean(k) && Boolean(c.enabled),
        model: c.model ?? '',
        baseUrl: c.baseUrl ?? '',
        label: c.label ?? '',
        updatedAt: k?.updatedAt.toISOString() ?? null,
      };
    });
  }

  async update(
    actorId: string,
    id: AiProviderId,
    body: AiProviderUpdate,
  ): Promise<AiProviderStatus> {
    const cfg = await this.config();
    const current = cfg[id] ?? {};
    const hasKey =
      Boolean(body.apiKey) ||
      Boolean(
        await this.prisma.integrationSetting.findUnique({
          where: { integration_key: { integration: integration(id), key: 'api_key' } },
        }),
      );
    const next: ProviderConfig = {
      ...current,
      ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
      ...(body.model !== undefined ? { model: body.model } : {}),
      ...(body.baseUrl !== undefined ? { baseUrl: body.baseUrl } : {}),
      ...(body.label !== undefined ? { label: body.label } : {}),
    };
    if (next.enabled && !hasKey)
      throw new BadRequestException('Add an API key before turning this on');
    if (next.enabled && id === 'custom' && !next.baseUrl)
      throw new BadRequestException('Add the base URL for this provider');

    await this.prisma.$transaction(async (tx) => {
      if (body.apiKey) {
        const valueEnc = encryptSecret(body.apiKey, loadEnv().ENCRYPTION_KEY);
        await tx.integrationSetting.upsert({
          where: { integration_key: { integration: integration(id), key: 'api_key' } },
          update: { valueEnc, last4: last4(body.apiKey), updatedBy: actorId },
          create: {
            integration: integration(id),
            key: 'api_key',
            valueEnc,
            last4: last4(body.apiKey),
            updatedBy: actorId,
          },
        });
      }
      await this.saveConfig(tx, actorId, { ...cfg, [id]: next });
      await this.audit.record(
        {
          action: 'ai.provider.update',
          entityType: 'ai_provider',
          entityId: id,
          before: current,
          // never the key itself — only that it changed and its last 4
          after: {
            ...next,
            ...(body.apiKey ? { keyChanged: true, last4: last4(body.apiKey) } : {}),
          },
        },
        tx,
      );
    });
    return (await this.list()).find((p) => p.id === id)!;
  }

  async removeKey(actorId: string, id: AiProviderId): Promise<AiProviderStatus> {
    const cfg = await this.config();
    await this.prisma.$transaction(async (tx) => {
      await tx.integrationSetting.deleteMany({
        where: { integration: integration(id), key: 'api_key' },
      });
      await this.saveConfig(tx, actorId, { ...cfg, [id]: { ...cfg[id], enabled: false } });
      await this.audit.record(
        { action: 'ai.provider.key.delete', entityType: 'ai_provider', entityId: id },
        tx,
      );
    });
    return (await this.list()).find((p) => p.id === id)!;
  }

  /** Decrypted key + config for the AI Gateway. Server-side only — never sent to a client. */
  async credentials(id: AiProviderId) {
    const row = await this.prisma.integrationSetting.findUnique({
      where: { integration_key: { integration: integration(id), key: 'api_key' } },
    });
    if (!row) return null;
    const c = (await this.config())[id] ?? {};
    return {
      apiKey: decryptSecret(row.valueEnc, loadEnv().ENCRYPTION_KEY),
      ...c,
      enabled: Boolean(c.enabled),
    };
  }

  private async config(): Promise<Partial<Record<AiProviderId, ProviderConfig>>> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: SETTINGS_KEY } });
    return (row?.value ?? {}) as Partial<Record<AiProviderId, ProviderConfig>>;
  }

  private saveConfig(tx: Prisma.TransactionClient, actorId: string, value: object) {
    return tx.appSetting.upsert({
      where: { key: SETTINGS_KEY },
      update: { value: value as Prisma.InputJsonValue, updatedBy: actorId },
      create: { key: SETTINGS_KEY, value: value as Prisma.InputJsonValue, updatedBy: actorId },
    });
  }
}

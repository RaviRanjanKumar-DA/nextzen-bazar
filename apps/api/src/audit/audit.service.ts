import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { currentContext } from '../access/request-context';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntry {
  action: string; // e.g. "user.block", "user.role.grant"
  entityType: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  actorId?: string; // defaults to the logged-in user
}

/** Writes to the append-only audit_logs table, filling actor, IP and request id from the request context. */
@Injectable()
export class AuditService {
  private readonly log = new Logger('Audit');

  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    const ctx = currentContext();
    const db = tx ?? this.prisma;
    try {
      await db.auditLog.create({
        data: {
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId,
          actorId: entry.actorId ?? ctx?.userId ?? null,
          before: toJson(entry.before),
          after: toJson(entry.after),
          ip: ctx?.ip?.slice(0, 45),
          requestId: ctx?.requestId,
        },
      });
    } catch (e) {
      // Inside a transaction the caller must fail too; outside, never break the request over an audit write.
      if (tx) throw e;
      this.log.error(`audit write failed for ${entry.action}: ${(e as Error).message}`);
    }
  }
}

function toJson(v: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
  if (v === undefined) return undefined;
  if (v === null) return Prisma.JsonNull;
  return JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
}

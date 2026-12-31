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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const request_context_1 = require("../access/request-context");
const prisma_service_1 = require("../prisma/prisma.service");
/** Writes to the append-only audit_logs table, filling actor, IP and request id from the request context. */
let AuditService = class AuditService {
    prisma;
    log = new common_1.Logger('Audit');
    constructor(prisma) {
        this.prisma = prisma;
    }
    async record(entry, tx) {
        const ctx = (0, request_context_1.currentContext)();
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
        }
        catch (e) {
            // Inside a transaction the caller must fail too; outside, never break the request over an audit write.
            if (tx)
                throw e;
            this.log.error(`audit write failed for ${entry.action}: ${e.message}`);
        }
    }
};
exports.AuditService = AuditService;
exports.AuditService = AuditService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AuditService);
function toJson(v) {
    if (v === undefined)
        return undefined;
    if (v === null)
        return client_1.Prisma.JsonNull;
    return JSON.parse(JSON.stringify(v));
}
//# sourceMappingURL=audit.service.js.map
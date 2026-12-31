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
exports.AdminAccountsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const ledger_service_1 = require("./ledger.service");
const Type = () => (0, common_1.Param)('type', new common_1.ParseEnumPipe(Object.fromEntries(shared_1.PARTNER_TYPES.map((t) => [t, t]))));
let AdminAccountsController = class AdminAccountsController {
    ledger;
    constructor(ledger) {
        this.ledger = ledger;
    }
    list(q) {
        return this.ledger.list(q);
    }
    settings() {
        return this.ledger.settings();
    }
    saveSettings(u, b) {
        return this.ledger.saveSettings(u.id, b);
    }
    account(type, id, q) {
        return this.ledger.account(type, id, q.page);
    }
    record(u, type, id, b) {
        return this.ledger.record(u.id, type, id, b);
    }
};
exports.AdminAccountsController = AdminAccountsController;
__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('payouts.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'What each shop or worker owes us, or we owe them' }),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.accountListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminAccountsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('settings'),
    (0, decorators_1.RequirePermissions)('payouts.manage'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminAccountsController.prototype, "settings", null);
__decorate([
    (0, common_1.Put)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'UPI ID that shops and workers pay their commission to' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.accountSettingsSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AdminAccountsController.prototype, "saveSettings", null);
__decorate([
    (0, common_1.Get)(':type/:id'),
    (0, decorators_1.RequirePermissions)('payouts.manage'),
    __param(0, Type()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.accountPageSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", void 0)
], AdminAccountsController.prototype, "account", null);
__decorate([
    (0, common_1.Post)(':type/:id/entries'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('payouts.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Write down money received or paid, or a correction' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, Type()),
    __param(2, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(3, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.ledgerEntrySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", void 0)
], AdminAccountsController.prototype, "record", null);
exports.AdminAccountsController = AdminAccountsController = __decorate([
    (0, swagger_1.ApiTags)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin/accounts'),
    __metadata("design:paramtypes", [ledger_service_1.LedgerService])
], AdminAccountsController);
//# sourceMappingURL=accounts.controller.js.map
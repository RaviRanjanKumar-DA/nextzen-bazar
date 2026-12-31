"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.returnView = exports.returnInclude = void 0;
exports.returnInclude = {
    items: {
        include: {
            orderItem: { select: { id: true, name: true, variantLabel: true, variantId: true } },
        },
    },
};
/** `withCode`: only for the customer, who tells it once the money is back. */
const returnView = (r, withCode) => ({
    id: r.id,
    status: r.status,
    reason: r.reason,
    note: r.note,
    statusReason: r.statusReason,
    refundPaise: r.refundPaise,
    items: r.items.map(({ orderItem: i, qty }) => ({
        name: i.name,
        variantLabel: i.variantLabel,
        qty,
    })),
    createdAt: r.createdAt.toISOString(),
    closedAt: r.closedAt?.toISOString() ?? null,
    returnCode: withCode && r.status === 'approved' ? r.code : null,
});
exports.returnView = returnView;
//# sourceMappingURL=return-view.js.map
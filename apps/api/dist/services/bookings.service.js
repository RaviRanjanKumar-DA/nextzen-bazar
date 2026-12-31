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
exports.BookingsService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const ledger_service_1 = require("../accounts/ledger.service");
const alerts_service_1 = require("../alerts/alerts.service");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const service_catalog_service_1 = require("./service-catalog.service");
const MAX_CODE_MISSES = 5;
const SWEEP_MS = 5 * 60_000;
const GIVE_UP_MS = 60 * 60_000; // after the arrival window opened
/** Shown in the reader's language by the website. */
const NO_WORKER = 'no_worker';
const BUSY = ['assigned', 'on_the_way', 'in_progress'];
const include = {
    city: { select: { slug: true } },
    category: true,
    provider: true,
    items: { orderBy: { id: 'asc' } },
    events: { orderBy: { createdAt: 'asc' } },
};
const overlaps = (a, start, end) => a.slotStart < end && a.slotEnd > start;
const newCode = () => String((0, node_crypto_1.randomInt)(0, 10_000)).padStart(4, '0');
const changed = () => new common_1.ConflictException('This booking has changed. Please refresh.');
/**
 * Home-service bookings. A new booking is offered to every free worker of that kind in the city;
 * the first to accept gets it (staff can also assign one). Everything that uses up a worker's
 * time runs under one lock per city, so a slot is never promised twice.
 */
let BookingsService = class BookingsService {
    prisma;
    catalog;
    audit;
    ledger;
    alerts;
    log = new common_1.Logger('Bookings');
    timer;
    constructor(prisma, catalog, audit, ledger, alerts) {
        this.prisma = prisma;
        this.catalog = catalog;
        this.audit = audit;
        this.ledger = ledger;
        this.alerts = alerts;
    }
    onModuleInit() {
        this.timer = setInterval(() => {
            this.sweep().catch((e) => this.log.error(e));
        }, SWEEP_MS);
        this.timer.unref();
    }
    onModuleDestroy() {
        clearInterval(this.timer);
    }
    async lockCity(tx, cityId) {
        await tx.$executeRaw `SELECT pg_advisory_xact_lock(hashtext(${`services:${cityId}`})::bigint)`;
    }
    // ─── Free time ───
    /** How many more bookings of this kind can start and end then. `except`: a booking being moved. */
    async capacity(db, cityId, categoryId, except) {
        const live = { slotEnd: { gt: new Date() }, ...(except ? { id: { not: except } } : {}) };
        const span = { slotStart: true, slotEnd: true };
        const [workers, waiting] = await Promise.all([
            db.serviceProvider.findMany({
                where: { ...(0, service_catalog_service_1.taking)(cityId), skills: { some: { categoryId } } },
                select: { bookings: { where: { ...live, status: { in: BUSY } }, select: span } },
            }),
            db.booking.findMany({
                where: { ...live, cityId, categoryId, status: 'requested' },
                select: span,
            }),
        ]);
        return (start, end) => workers.filter((w) => !w.bookings.some((b) => overlaps(b, start, end))).length -
            waiting.filter((b) => overlaps(b, start, end)).length;
    }
    async slots(q) {
        const [city, category, rules] = await Promise.all([
            this.catalog.city(q.city),
            this.prisma.serviceCategory.findFirst({ where: { slug: q.category, isActive: true } }),
            this.catalog.settings(),
        ]);
        if (!city || !category)
            throw new common_1.NotFoundException('Service not found');
        const left = await this.capacity(this.prisma, city.id, category.id);
        return (0, shared_1.slotStarts)(rules, q.minutes).map((start) => ({
            start: start.toISOString(),
            free: left(start, (0, shared_1.jobEnd)(start, q.minutes)) > 0,
        }));
    }
    async checkSlot(tx, b) {
        const rules = await this.catalog.settings();
        const known = (0, shared_1.slotStarts)(rules, b.minutes).some((s) => s.getTime() === b.start.getTime());
        const left = await this.capacity(tx, b.cityId, b.categoryId, b.except);
        if (!known || left(b.start, (0, shared_1.jobEnd)(b.start, b.minutes)) <= 0)
            throw new common_1.ConflictException({
                message: 'This time was just taken. Please choose another time.',
                details: { reason: 'slot_taken' },
            });
    }
    // ─── Booking ───
    /** Safe to retry: the same requestId returns the booking already made. */
    async create(customerId, b) {
        const address = await this.prisma.address.findFirst({
            where: { id: b.addressId, userId: customerId, deletedAt: null },
            include: { city: true },
        });
        const city = address?.city && (await this.catalog.city(address.city.slug));
        if (!address || !city)
            throw new common_1.BadRequestException('Home services are not available at this address yet');
        const { commissionPercent } = await this.catalog.settings();
        await this.prisma.$transaction(async (tx) => {
            await this.lockCity(tx, city.id);
            const made = await tx.booking.findUnique({ where: { requestId: b.requestId } });
            if (made?.customerId === customerId)
                return;
            if (made)
                throw new common_1.ConflictException('Please open the booking page again');
            const waiting = await tx.booking.count({ where: { customerId, status: 'requested' } });
            if (waiting >= shared_1.MAX_OPEN_REQUESTS)
                throw new common_1.BadRequestException('You already have several bookings waiting for a worker. Please wait or call us.');
            const services = await tx.service.findMany({
                where: {
                    id: { in: b.items.map((i) => i.serviceId) },
                    isActive: true,
                    category: { slug: b.category, isActive: true },
                },
            });
            const items = b.items.flatMap(({ serviceId, qty }) => {
                const s = services.find((x) => x.id === serviceId);
                return s ? [{ s, qty }] : [];
            });
            const subtotalPaise = items.reduce((n, i) => n + i.s.pricePaise * i.qty, 0);
            if (items.length !== b.items.length || subtotalPaise !== b.expectedTotalPaise)
                throw new common_1.ConflictException({
                    message: 'Prices changed. Please check the new total.',
                    details: { reason: 'price_changed' },
                });
            const minutes = items.reduce((n, i) => n + i.s.minutes * i.qty, 0);
            if (minutes > shared_1.MAX_JOB_MINUTES)
                throw new common_1.BadRequestException('This is too much for one day. Please make two bookings.');
            const start = new Date(b.slotStart);
            const { categoryId } = items[0].s;
            await this.checkSlot(tx, { cityId: city.id, categoryId, minutes, start });
            const saved = await tx.booking.create({
                data: {
                    requestId: b.requestId,
                    customerId,
                    cityId: city.id,
                    categoryId,
                    slotStart: start,
                    slotEnd: (0, shared_1.jobEnd)(start, minutes),
                    minutes,
                    subtotalPaise,
                    totalPaise: subtotalPaise,
                    commissionPaise: Math.round((subtotalPaise * commissionPercent) / 100),
                    visitName: address.name,
                    visitPhone: address.phone,
                    visitAddress: [
                        address.line1,
                        address.line2,
                        address.landmark && `Near ${address.landmark}`,
                        address.cityName,
                        address.state,
                    ]
                        .filter(Boolean)
                        .join(', '),
                    visitPincode: address.pincode,
                    note: b.note,
                    finishCode: newCode(),
                    items: {
                        create: items.map(({ s, qty }) => ({
                            serviceId: s.id,
                            nameEn: s.nameEn,
                            nameHi: s.nameHi,
                            pricePaise: s.pricePaise,
                            qty,
                        })),
                    },
                    events: { create: { status: 'requested', actorId: customerId } },
                },
            });
            await this.tellWorkers(tx, saved);
        }, { timeout: 15_000 });
        return this.get({ requestId: b.requestId, customerId }, 'customer');
    }
    // ─── Reading ───
    async list(where, q, as) {
        const digits = q.q?.replace(/\D/g, '') ?? '';
        const text = { contains: q.q, mode: 'insensitive' };
        const full = {
            ...where,
            ...(q.status
                ? { status: q.status }
                : q.group === 'open'
                    ? { status: { in: [...shared_1.OPEN_BOOKING] } }
                    : q.group === 'done'
                        ? { status: { notIn: [...shared_1.OPEN_BOOKING] } }
                        : {}),
            ...(q.q
                ? {
                    OR: [
                        { visitName: text },
                        { provider: { name: text } },
                        ...(digits.length >= 4 ? [{ visitPhone: { contains: digits } }] : []),
                        ...(digits && Number(digits) < 2 ** 31 ? [{ number: Number(digits) }] : []),
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.booking.count({ where: full }),
            this.prisma.booking.findMany({
                where: full,
                include,
                // Workers and staff see the next visit first.
                orderBy: as !== 'customer' && q.group === 'open' ? { slotStart: 'asc' } : { createdAt: 'desc' },
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
        ]);
        return {
            items: rows.map((r) => this.view(r, as)),
            total,
            page: q.page,
            pageSize: q.pageSize,
        };
    }
    async get(where, as) {
        return this.view(await this.find(this.prisma, where), as);
    }
    async find(db, where) {
        const row = await db.booking.findFirst({ where, include });
        if (!row)
            throw new common_1.NotFoundException('Booking not found');
        return row;
    }
    // ─── Customer ───
    async cancel(customerId, id, reason) {
        const b = await this.find(this.prisma, { id, customerId });
        if (!(0, shared_1.canChangeBooking)(b.status))
            throw new common_1.ConflictException('The worker has already set off. Please call us for help.');
        await this.prisma.$transaction((tx) => this.move(tx, b, 'cancelled', customerId, reason));
        return this.get({ id }, 'customer');
    }
    /** A new time goes back to all workers: the first one may not be free then. */
    async reschedule(customerId, id, slotStart) {
        const start = new Date(slotStart);
        await this.prisma.$transaction(async (tx) => {
            const { cityId } = await this.find(tx, { id, customerId });
            await this.lockCity(tx, cityId);
            const b = await this.find(tx, { id, customerId });
            if (!(0, shared_1.canChangeBooking)(b.status))
                throw new common_1.ConflictException('The worker has already set off. Please call us for help.');
            if (start.getTime() === b.slotStart.getTime())
                return;
            const { categoryId, minutes } = b;
            await this.checkSlot(tx, { cityId, categoryId, minutes, start, except: id });
            await this.move(tx, b, 'requested', customerId, null, {
                slotStart: start,
                slotEnd: (0, shared_1.jobEnd)(start, minutes),
            });
        });
        return this.get({ id }, 'customer');
    }
    async review(customerId, id, r) {
        await this.prisma.$transaction(async (tx) => {
            const b = await this.find(tx, { id, customerId });
            if (b.status !== 'completed' || !b.providerId)
                throw new common_1.BadRequestException('You can rate the work after it is finished');
            const { count } = await tx.booking.updateMany({
                where: { id, rating: null },
                data: { rating: r.rating, comment: r.comment, ratedAt: new Date() },
            });
            if (!count)
                throw new common_1.ConflictException('You have already rated this work');
            await tx.serviceProvider.update({
                where: { id: b.providerId },
                data: { ratingSum: { increment: r.rating }, ratingCount: { increment: 1 } },
            });
        });
        return this.get({ id }, 'customer');
    }
    // ─── Worker ───
    /** Jobs nobody has taken yet that this worker could do. */
    async openJobs(p) {
        if (!p.isOnline)
            return [];
        const [rows, mine] = await Promise.all([
            this.prisma.booking.findMany({
                where: {
                    status: 'requested',
                    cityId: p.cityId,
                    customerId: { not: p.userId },
                    category: { providers: { some: { providerId: p.id } } },
                    slotStart: { gt: new Date(Date.now() - GIVE_UP_MS) },
                },
                include,
                orderBy: { slotStart: 'asc' },
                take: 50,
            }),
            this.prisma.booking.findMany({
                where: { providerId: p.id, status: { in: BUSY } },
                select: { slotStart: true, slotEnd: true },
            }),
        ]);
        return rows
            .filter((r) => !mine.some((m) => overlaps(m, r.slotStart, r.slotEnd)))
            .map((r) => this.view(r, 'pool'));
    }
    async accept(p, id) {
        await this.prisma.$transaction(async (tx) => {
            await this.lockCity(tx, p.cityId);
            const b = await this.find(tx, { id, cityId: p.cityId });
            if (b.status !== 'requested')
                throw new common_1.ConflictException('Another worker has already taken this job');
            await this.checkWorker(tx, b, p.id);
            await this.move(tx, b, 'assigned', p.userId, null, { providerId: p.id });
        });
        return this.get({ id }, 'provider');
    }
    /** Active, does this work, and has no other job at that time. Call it under the city's lock. */
    async checkWorker(tx, b, providerId) {
        const p = await tx.serviceProvider.findFirst({
            where: {
                id: providerId,
                cityId: b.cityId,
                status: 'approved',
                skills: { some: { categoryId: b.categoryId } },
            },
        });
        if (!p)
            throw new common_1.BadRequestException('This worker cannot do this job');
        if (p.userId === b.customerId)
            throw new common_1.BadRequestException('You cannot take your own booking');
        const clash = await tx.booking.count({
            where: {
                providerId,
                id: { not: b.id },
                status: { in: BUSY },
                slotStart: { lt: b.slotEnd },
                slotEnd: { gt: b.slotStart },
            },
        });
        if (clash)
            throw new common_1.ConflictException('There is already a job at this time');
    }
    async providerUpdate(p, id, u) {
        const b = await this.find(this.prisma, { id, providerId: p.id });
        if (!shared_1.PROVIDER_NEXT[b.status].includes(u.status))
            throw changed();
        if (u.status === 'completed')
            await this.checkCode(b, u.code);
        await this.prisma.$transaction((tx) => this.move(tx, b, u.status, p.userId, u.status === 'requested' ? u.reason : null));
        // Given back: it is no longer this worker's to see.
        return u.status === 'requested' ? { ok: true } : this.get({ id }, 'provider');
    }
    /** Sets (not adds) the extra charge. The code changes, so the customer always sees it first. */
    async setExtra(p, id, e) {
        const b = await this.find(this.prisma, { id, providerId: p.id });
        const { count } = await this.prisma.booking.updateMany({
            where: { id, providerId: p.id, status: 'in_progress' },
            data: {
                extraPaise: e.extraPaise,
                extraNote: e.extraPaise ? e.extraNote : null,
                totalPaise: b.subtotalPaise + e.extraPaise,
                finishCode: newCode(),
            },
        });
        if (!count)
            throw new common_1.ConflictException('Start the work first');
        return this.get({ id }, 'provider');
    }
    /** Misses are counted outside the status change, so a wrong guess is never rolled back. */
    async checkCode(b, code) {
        // Claim a try first: parallel guesses cannot get past the limit.
        const { count } = await this.prisma.booking.updateMany({
            where: { id: b.id, finishCodeMisses: { lt: MAX_CODE_MISSES } },
            data: { finishCodeMisses: { increment: 1 } },
        });
        if (!count)
            throw new common_1.BadRequestException('Too many wrong codes. Please call support to finish it.');
        if (code !== b.finishCode)
            throw new common_1.BadRequestException('Wrong code. Ask the customer to read it again.');
    }
    // ─── Staff ───
    /** Workers who could do this booking, free ones only. */
    async workersFor(id) {
        const b = await this.find(this.prisma, { id });
        const rows = await this.prisma.serviceProvider.findMany({
            where: {
                cityId: b.cityId,
                status: 'approved',
                userId: { not: b.customerId },
                id: b.providerId ? { not: b.providerId } : undefined,
                skills: { some: { categoryId: b.categoryId } },
                bookings: {
                    none: {
                        status: { in: BUSY },
                        slotStart: { lt: b.slotEnd },
                        slotEnd: { gt: b.slotStart },
                    },
                },
            },
            orderBy: [{ isOnline: 'desc' }, { jobsDone: 'desc' }],
            take: 100,
        });
        return rows.map((p) => ({
            id: p.id,
            name: p.name,
            phone: p.phone,
            isOnline: p.isOnline,
            rating: (0, service_catalog_service_1.average)(p.ratingSum, p.ratingCount),
        }));
    }
    async adminUpdate(actorId, id, u) {
        await this.prisma.$transaction(async (tx) => {
            const { cityId } = await this.find(tx, { id });
            await this.lockCity(tx, cityId);
            const b = await this.find(tx, { id });
            if (!shared_1.OPEN_BOOKING.includes(b.status))
                throw new common_1.ConflictException('This booking is already finished');
            if (u.status === 'assigned') {
                if (b.status === 'in_progress')
                    throw new common_1.ConflictException('The work has already started');
                if (b.providerId === u.providerId)
                    throw new common_1.ConflictException('This worker already has the job');
                await this.checkWorker(tx, b, u.providerId);
                await this.move(tx, b, 'assigned', actorId, null, { providerId: u.providerId });
            }
            else {
                if (u.status === 'completed' && !b.providerId)
                    throw new common_1.BadRequestException('Assign a worker first');
                await this.move(tx, b, u.status, actorId, u.reason);
            }
            await this.audit.record({
                action: `booking.${u.status}`,
                entityType: 'booking',
                entityId: id,
                before: { status: b.status, providerId: b.providerId },
                after: u,
            }, tx);
        });
        return this.get({ id }, 'staff');
    }
    /** A suspended worker's visits go back to the others. Work already going on is left to staff. */
    async releaseAll(tx, providerId, actorId) {
        const rows = await tx.booking.findMany({
            where: { providerId, status: { in: ['assigned', 'on_the_way'] } },
            include,
        });
        for (const b of rows)
            await this.move(tx, b, 'requested', actorId, null);
    }
    /** Ends bookings nobody took. Safe on several servers at once: each change checks the status. */
    async sweep(now = new Date()) {
        const rows = await this.prisma.booking.findMany({
            where: { status: 'requested', slotStart: { lt: new Date(now.getTime() - GIVE_UP_MS) } },
            include,
            take: 200,
        });
        let ended = 0;
        for (const b of rows)
            try {
                await this.prisma.$transaction((tx) => this.move(tx, b, 'cancelled', null, NO_WORKER));
                ended++;
            }
            catch (e) {
                if (!(e instanceof common_1.ConflictException))
                    throw e; // someone took it just now
            }
        return ended;
    }
    // ─── Shared ───
    async move(tx, b, to, actorId, reason, data = {}) {
        // Only from the state we looked at, so two people cannot both act on it.
        const { count } = await tx.booking.updateMany({
            where: { id: b.id, status: b.status, providerId: b.providerId },
            data: {
                ...data,
                status: to,
                statusReason: to === 'cancelled' || to === 'completed' ? reason : null,
                ...(to === 'requested' ? { providerId: null } : {}),
                ...(to === 'completed'
                    ? { completedAt: new Date(), paymentStatus: 'paid' } // cash was collected
                    : {}),
                ...(to === 'cancelled' ? { paymentStatus: 'void', commissionPaise: 0 } : {}),
            },
        });
        if (!count)
            throw changed();
        await tx.bookingEvent.create({
            data: { bookingId: b.id, status: to, note: reason, actorId },
        });
        await this.tell(tx, b, to, actorId, reason, data);
        if (to === 'completed' && b.providerId) {
            await tx.serviceProvider.update({
                where: { id: b.providerId },
                data: { jobsDone: { increment: 1 } },
            });
            // The worker has the cash, so the worker owes us the commission.
            await this.ledger.post(tx, 'provider', b.providerId, {
                kind: 'commission',
                amountPaise: -b.commissionPaise,
                bookingId: b.id,
                key: `booking:${b.id}:commission`,
            });
        }
    }
    /** A job is free: every worker who could take it hears about it. */
    async tellWorkers(tx, b, except) {
        const workers = await tx.serviceProvider.findMany({
            where: {
                ...(0, service_catalog_service_1.taking)(b.cityId),
                ...(except ? { id: { not: except } } : {}),
                skills: { some: { categoryId: b.categoryId } },
                bookings: {
                    none: {
                        status: { in: BUSY },
                        slotStart: { lt: b.slotEnd },
                        slotEnd: { gt: b.slotStart },
                    },
                },
            },
            select: { userId: true },
        });
        const to = workers.map((w) => w.userId);
        const vars = { ref: (0, shared_1.bookingNumber)(b.number), amount: (0, shared_1.formatINR)(b.totalPaise) };
        await this.alerts.add(tx, 'job_new', to, { path: '/provider', vars, by: b.customerId });
    }
    async tell(tx, b, to, by, reason, data) {
        const vars = { ref: (0, shared_1.bookingNumber)(b.number) };
        const event = {
            requested: 'booking_waiting',
            assigned: 'booking_assigned',
            on_the_way: 'booking_on_the_way',
            in_progress: 'booking_started',
            completed: 'booking_completed',
            cancelled: reason === NO_WORKER ? 'booking_no_worker' : 'booking_cancelled',
        };
        await this.alerts.add(tx, event[to], b.customerId, { path: `/bookings/${b.id}`, vars, by });
        const worker = { path: '/provider/jobs', vars, by };
        if (b.provider && (to === 'requested' || to === 'assigned' || to === 'cancelled'))
            await this.alerts.add(tx, 'job_cancelled', b.provider.userId, worker);
        if (to === 'assigned') {
            const id = data.providerId;
            const { userId } = await tx.serviceProvider.findUniqueOrThrow({ where: { id } });
            await this.alerts.add(tx, 'job_assigned', userId, worker);
        }
        if (to === 'requested') {
            const slotStart = data.slotStart ?? b.slotStart;
            const slotEnd = data.slotEnd ?? b.slotEnd;
            await this.tellWorkers(tx, { ...b, slotStart, slotEnd }, b.providerId);
        }
    }
    view(b, as) {
        const open = shared_1.OPEN_BOOKING.includes(b.status);
        // Workers see where to go only while the job is theirs and open.
        const hide = as === 'pool' || (as === 'provider' && !open);
        const p = b.provider;
        return {
            id: b.id,
            number: (0, shared_1.bookingNumber)(b.number),
            status: b.status,
            statusReason: b.statusReason,
            city: b.city.slug,
            category: {
                slug: b.category.slug,
                nameEn: b.category.nameEn,
                nameHi: b.category.nameHi,
                icon: b.category.icon,
            },
            slotStart: b.slotStart.toISOString(),
            items: b.items.map((i) => ({
                nameEn: i.nameEn,
                nameHi: i.nameHi,
                pricePaise: i.pricePaise,
                qty: i.qty,
            })),
            minutes: b.minutes,
            subtotalPaise: b.subtotalPaise,
            extraPaise: b.extraPaise,
            extraNote: b.extraNote,
            totalPaise: b.totalPaise,
            paymentStatus: b.paymentStatus,
            createdAt: b.createdAt.toISOString(),
            completedAt: b.completedAt?.toISOString() ?? null,
            worker: p && {
                id: p.id,
                name: p.name,
                phone: as === 'staff' || (as === 'customer' && open) ? p.phone : null,
                rating: (0, service_catalog_service_1.average)(p.ratingSum, p.ratingCount),
                ratingCount: p.ratingCount,
                experienceYears: p.experienceYears,
                photoId: p.photoCheckedAt ? p.photoFileId : null,
            },
            visit: {
                name: as === 'pool' ? b.visitName.split(' ')[0] : b.visitName,
                phone: as === 'pool' ? '' : hide ? `••••••${b.visitPhone.slice(-4)}` : b.visitPhone,
                address: hide ? '' : b.visitAddress,
                pincode: b.visitPincode,
            },
            note: b.note,
            // The pool does not see why another worker gave the job back.
            events: as === 'pool'
                ? []
                : b.events.map((e) => ({
                    status: e.status,
                    note: e.note,
                    createdAt: e.createdAt.toISOString(),
                })),
            finishCode: as === 'customer' && b.status === 'in_progress' ? b.finishCode : null,
            commissionPaise: as === 'customer' ? null : b.commissionPaise,
            rating: b.rating,
        };
    }
};
exports.BookingsService = BookingsService;
exports.BookingsService = BookingsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        service_catalog_service_1.ServiceCatalogService,
        audit_service_1.AuditService,
        ledger_service_1.LedgerService,
        alerts_service_1.AlertsService])
], BookingsService);
//# sourceMappingURL=bookings.service.js.map
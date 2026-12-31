import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Prisma, type Booking, type ServiceProvider } from '@prisma/client';
import {
  bookingNumber,
  formatINR,
  canChangeBooking,
  jobEnd,
  MAX_JOB_MINUTES,
  MAX_OPEN_REQUESTS,
  OPEN_BOOKING,
  PROVIDER_NEXT,
  slotStarts,
  type AdminBookingUpdate,
  type BookingData,
  type BookingListQuery,
  type BookingPage,
  type BookingStatus,
  type BookingView,
  type ExtraCharge,
  type ProviderJobUpdate,
  type ServiceSlot,
  type SlotQuery,
} from '@nextzen/shared';
import { LedgerService } from '../accounts/ledger.service';
import { AlertsService } from '../alerts/alerts.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { average, ServiceCatalogService, taking } from './service-catalog.service';

type Tx = Prisma.TransactionClient;
/** `pool`: a worker looking at a job nobody has taken, so no phone number or address yet. */
type Viewer = 'customer' | 'provider' | 'pool' | 'staff';
const MAX_CODE_MISSES = 5;
const SWEEP_MS = 5 * 60_000;
const GIVE_UP_MS = 60 * 60_000; // after the arrival window opened
/** Shown in the reader's language by the website. */
const NO_WORKER = 'no_worker';
const BUSY: BookingStatus[] = ['assigned', 'on_the_way', 'in_progress'];

const include = {
  city: { select: { slug: true } },
  category: true,
  provider: true,
  items: { orderBy: { id: 'asc' } },
  events: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.BookingInclude;
type Row = Prisma.BookingGetPayload<{ include: typeof include }>;
type Span = { slotStart: Date; slotEnd: Date };

const overlaps = (a: Span, start: Date, end: Date) => a.slotStart < end && a.slotEnd > start;
const newCode = () => String(randomInt(0, 10_000)).padStart(4, '0');
const changed = () => new ConflictException('This booking has changed. Please refresh.');

/**
 * Home-service bookings. A new booking is offered to every free worker of that kind in the city;
 * the first to accept gets it (staff can also assign one). Everything that uses up a worker's
 * time runs under one lock per city, so a slot is never promised twice.
 */
@Injectable()
export class BookingsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Bookings');
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalogService,
    private readonly audit: AuditService,
    private readonly ledger: LedgerService,
    private readonly alerts: AlertsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      this.sweep().catch((e: unknown) => this.log.error(e));
    }, SWEEP_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async lockCity(tx: Tx, cityId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`services:${cityId}`})::bigint)`;
  }

  // ─── Free time ───

  /** How many more bookings of this kind can start and end then. `except`: a booking being moved. */
  private async capacity(db: Tx, cityId: string, categoryId: string, except?: string) {
    const live = { slotEnd: { gt: new Date() }, ...(except ? { id: { not: except } } : {}) };
    const span = { slotStart: true, slotEnd: true };
    const [workers, waiting] = await Promise.all([
      db.serviceProvider.findMany({
        where: { ...taking(cityId), skills: { some: { categoryId } } },
        select: { bookings: { where: { ...live, status: { in: BUSY } }, select: span } },
      }),
      db.booking.findMany({
        where: { ...live, cityId, categoryId, status: 'requested' },
        select: span,
      }),
    ]);
    return (start: Date, end: Date) =>
      workers.filter((w) => !w.bookings.some((b) => overlaps(b, start, end))).length -
      waiting.filter((b) => overlaps(b, start, end)).length;
  }

  async slots(q: SlotQuery): Promise<ServiceSlot[]> {
    const [city, category, rules] = await Promise.all([
      this.catalog.city(q.city),
      this.prisma.serviceCategory.findFirst({ where: { slug: q.category, isActive: true } }),
      this.catalog.settings(),
    ]);
    if (!city || !category) throw new NotFoundException('Service not found');
    const left = await this.capacity(this.prisma, city.id, category.id);
    return slotStarts(rules, q.minutes).map((start) => ({
      start: start.toISOString(),
      free: left(start, jobEnd(start, q.minutes)) > 0,
    }));
  }

  private async checkSlot(
    tx: Tx,
    b: { cityId: string; categoryId: string; minutes: number; start: Date; except?: string },
  ): Promise<void> {
    const rules = await this.catalog.settings();
    const known = slotStarts(rules, b.minutes).some((s) => s.getTime() === b.start.getTime());
    const left = await this.capacity(tx, b.cityId, b.categoryId, b.except);
    if (!known || left(b.start, jobEnd(b.start, b.minutes)) <= 0)
      throw new ConflictException({
        message: 'This time was just taken. Please choose another time.',
        details: { reason: 'slot_taken' },
      });
  }

  // ─── Booking ───

  /** Safe to retry: the same requestId returns the booking already made. */
  async create(customerId: string, b: BookingData): Promise<BookingView> {
    const address = await this.prisma.address.findFirst({
      where: { id: b.addressId, userId: customerId, deletedAt: null },
      include: { city: true },
    });
    const city = address?.city && (await this.catalog.city(address.city.slug));
    if (!address || !city)
      throw new BadRequestException('Home services are not available at this address yet');
    const { commissionPercent } = await this.catalog.settings();

    await this.prisma.$transaction(
      async (tx) => {
        await this.lockCity(tx, city.id);
        const made = await tx.booking.findUnique({ where: { requestId: b.requestId } });
        if (made?.customerId === customerId) return;
        if (made) throw new ConflictException('Please open the booking page again');

        const waiting = await tx.booking.count({ where: { customerId, status: 'requested' } });
        if (waiting >= MAX_OPEN_REQUESTS)
          throw new BadRequestException(
            'You already have several bookings waiting for a worker. Please wait or call us.',
          );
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
          throw new ConflictException({
            message: 'Prices changed. Please check the new total.',
            details: { reason: 'price_changed' },
          });
        const minutes = items.reduce((n, i) => n + i.s.minutes * i.qty, 0);
        if (minutes > MAX_JOB_MINUTES)
          throw new BadRequestException('This is too much for one day. Please make two bookings.');
        const start = new Date(b.slotStart);
        const { categoryId } = items[0]!.s;
        await this.checkSlot(tx, { cityId: city.id, categoryId, minutes, start });

        const saved = await tx.booking.create({
          data: {
            requestId: b.requestId,
            customerId,
            cityId: city.id,
            categoryId,
            slotStart: start,
            slotEnd: jobEnd(start, minutes),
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
      },
      { timeout: 15_000 },
    );
    return this.get({ requestId: b.requestId, customerId }, 'customer');
  }

  // ─── Reading ───

  async list(
    where: Prisma.BookingWhereInput,
    q: BookingListQuery,
    as: Viewer,
  ): Promise<BookingPage> {
    const digits = q.q?.replace(/\D/g, '') ?? '';
    const text = { contains: q.q, mode: 'insensitive' as const };
    const full: Prisma.BookingWhereInput = {
      ...where,
      ...(q.status
        ? { status: q.status }
        : q.group === 'open'
          ? { status: { in: [...OPEN_BOOKING] } }
          : q.group === 'done'
            ? { status: { notIn: [...OPEN_BOOKING] } }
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
        orderBy:
          as !== 'customer' && q.group === 'open' ? { slotStart: 'asc' } : { createdAt: 'desc' },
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

  async get(where: Prisma.BookingWhereInput, as: Viewer): Promise<BookingView> {
    return this.view(await this.find(this.prisma, where), as);
  }

  private async find(db: Tx, where: Prisma.BookingWhereInput): Promise<Row> {
    const row = await db.booking.findFirst({ where, include });
    if (!row) throw new NotFoundException('Booking not found');
    return row;
  }

  // ─── Customer ───

  async cancel(customerId: string, id: string, reason: string): Promise<BookingView> {
    const b = await this.find(this.prisma, { id, customerId });
    if (!canChangeBooking(b.status))
      throw new ConflictException('The worker has already set off. Please call us for help.');
    await this.prisma.$transaction((tx) => this.move(tx, b, 'cancelled', customerId, reason));
    return this.get({ id }, 'customer');
  }

  /** A new time goes back to all workers: the first one may not be free then. */
  async reschedule(customerId: string, id: string, slotStart: string): Promise<BookingView> {
    const start = new Date(slotStart);
    await this.prisma.$transaction(async (tx) => {
      const { cityId } = await this.find(tx, { id, customerId });
      await this.lockCity(tx, cityId);
      const b = await this.find(tx, { id, customerId });
      if (!canChangeBooking(b.status))
        throw new ConflictException('The worker has already set off. Please call us for help.');
      if (start.getTime() === b.slotStart.getTime()) return;
      const { categoryId, minutes } = b;
      await this.checkSlot(tx, { cityId, categoryId, minutes, start, except: id });
      await this.move(tx, b, 'requested', customerId, null, {
        slotStart: start,
        slotEnd: jobEnd(start, minutes),
      });
    });
    return this.get({ id }, 'customer');
  }

  async review(
    customerId: string,
    id: string,
    r: { rating: number; comment?: string },
  ): Promise<BookingView> {
    await this.prisma.$transaction(async (tx) => {
      const b = await this.find(tx, { id, customerId });
      if (b.status !== 'completed' || !b.providerId)
        throw new BadRequestException('You can rate the work after it is finished');
      const { count } = await tx.booking.updateMany({
        where: { id, rating: null },
        data: { rating: r.rating, comment: r.comment, ratedAt: new Date() },
      });
      if (!count) throw new ConflictException('You have already rated this work');
      await tx.serviceProvider.update({
        where: { id: b.providerId },
        data: { ratingSum: { increment: r.rating }, ratingCount: { increment: 1 } },
      });
    });
    return this.get({ id }, 'customer');
  }

  // ─── Worker ───

  /** Jobs nobody has taken yet that this worker could do. */
  async openJobs(p: ServiceProvider): Promise<BookingView[]> {
    if (!p.isOnline) return [];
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

  async accept(p: ServiceProvider, id: string): Promise<BookingView> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockCity(tx, p.cityId);
      const b = await this.find(tx, { id, cityId: p.cityId });
      if (b.status !== 'requested')
        throw new ConflictException('Another worker has already taken this job');
      await this.checkWorker(tx, b, p.id);
      await this.move(tx, b, 'assigned', p.userId, null, { providerId: p.id });
    });
    return this.get({ id }, 'provider');
  }

  /** Active, does this work, and has no other job at that time. Call it under the city's lock. */
  private async checkWorker(tx: Tx, b: Row, providerId: string): Promise<void> {
    const p = await tx.serviceProvider.findFirst({
      where: {
        id: providerId,
        cityId: b.cityId,
        status: 'approved',
        skills: { some: { categoryId: b.categoryId } },
      },
    });
    if (!p) throw new BadRequestException('This worker cannot do this job');
    if (p.userId === b.customerId)
      throw new BadRequestException('You cannot take your own booking');
    const clash = await tx.booking.count({
      where: {
        providerId,
        id: { not: b.id },
        status: { in: BUSY },
        slotStart: { lt: b.slotEnd },
        slotEnd: { gt: b.slotStart },
      },
    });
    if (clash) throw new ConflictException('There is already a job at this time');
  }

  async providerUpdate(
    p: ServiceProvider,
    id: string,
    u: ProviderJobUpdate,
  ): Promise<BookingView | { ok: true }> {
    const b = await this.find(this.prisma, { id, providerId: p.id });
    if (!PROVIDER_NEXT[b.status].includes(u.status)) throw changed();
    if (u.status === 'completed') await this.checkCode(b, u.code);
    await this.prisma.$transaction((tx) =>
      this.move(tx, b, u.status, p.userId, u.status === 'requested' ? u.reason : null),
    );
    // Given back: it is no longer this worker's to see.
    return u.status === 'requested' ? { ok: true } : this.get({ id }, 'provider');
  }

  /** Sets (not adds) the extra charge. The code changes, so the customer always sees it first. */
  async setExtra(p: ServiceProvider, id: string, e: ExtraCharge): Promise<BookingView> {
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
    if (!count) throw new ConflictException('Start the work first');
    return this.get({ id }, 'provider');
  }

  /** Misses are counted outside the status change, so a wrong guess is never rolled back. */
  private async checkCode(b: Row, code: string): Promise<void> {
    // Claim a try first: parallel guesses cannot get past the limit.
    const { count } = await this.prisma.booking.updateMany({
      where: { id: b.id, finishCodeMisses: { lt: MAX_CODE_MISSES } },
      data: { finishCodeMisses: { increment: 1 } },
    });
    if (!count)
      throw new BadRequestException('Too many wrong codes. Please call support to finish it.');
    if (code !== b.finishCode)
      throw new BadRequestException('Wrong code. Ask the customer to read it again.');
  }

  // ─── Staff ───

  /** Workers who could do this booking, free ones only. */
  async workersFor(id: string) {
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
      rating: average(p.ratingSum, p.ratingCount),
    }));
  }

  async adminUpdate(actorId: string, id: string, u: AdminBookingUpdate): Promise<BookingView> {
    await this.prisma.$transaction(async (tx) => {
      const { cityId } = await this.find(tx, { id });
      await this.lockCity(tx, cityId);
      const b = await this.find(tx, { id });
      if (!OPEN_BOOKING.includes(b.status))
        throw new ConflictException('This booking is already finished');
      if (u.status === 'assigned') {
        if (b.status === 'in_progress') throw new ConflictException('The work has already started');
        if (b.providerId === u.providerId)
          throw new ConflictException('This worker already has the job');
        await this.checkWorker(tx, b, u.providerId);
        await this.move(tx, b, 'assigned', actorId, null, { providerId: u.providerId });
      } else {
        if (u.status === 'completed' && !b.providerId)
          throw new BadRequestException('Assign a worker first');
        await this.move(tx, b, u.status, actorId, u.reason);
      }
      await this.audit.record(
        {
          action: `booking.${u.status}`,
          entityType: 'booking',
          entityId: id,
          before: { status: b.status, providerId: b.providerId },
          after: u,
        },
        tx,
      );
    });
    return this.get({ id }, 'staff');
  }

  /** A suspended worker's visits go back to the others. Work already going on is left to staff. */
  async releaseAll(tx: Tx, providerId: string, actorId: string): Promise<void> {
    const rows = await tx.booking.findMany({
      where: { providerId, status: { in: ['assigned', 'on_the_way'] } },
      include,
    });
    for (const b of rows) await this.move(tx, b, 'requested', actorId, null);
  }

  /** Ends bookings nobody took. Safe on several servers at once: each change checks the status. */
  async sweep(now = new Date()): Promise<number> {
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
      } catch (e) {
        if (!(e instanceof ConflictException)) throw e; // someone took it just now
      }
    return ended;
  }

  // ─── Shared ───

  private async move(
    tx: Tx,
    b: Row,
    to: BookingStatus,
    actorId: string | null,
    reason: string | null,
    data: Prisma.BookingUncheckedUpdateManyInput = {},
  ): Promise<void> {
    // Only from the state we looked at, so two people cannot both act on it.
    const { count } = await tx.booking.updateMany({
      where: { id: b.id, status: b.status, providerId: b.providerId },
      data: {
        ...data,
        status: to,
        statusReason: to === 'cancelled' || to === 'completed' ? reason : null,
        ...(to === 'requested' ? { providerId: null } : {}),
        ...(to === 'completed'
          ? { completedAt: new Date(), paymentStatus: 'paid' as const } // cash was collected
          : {}),
        ...(to === 'cancelled' ? { paymentStatus: 'void' as const, commissionPaise: 0 } : {}),
      },
    });
    if (!count) throw changed();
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
  private async tellWorkers(tx: Tx, b: Booking, except?: string | null): Promise<void> {
    const workers = await tx.serviceProvider.findMany({
      where: {
        ...taking(b.cityId),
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
    const vars = { ref: bookingNumber(b.number), amount: formatINR(b.totalPaise) };
    await this.alerts.add(tx, 'job_new', to, { path: '/provider', vars, by: b.customerId });
  }

  private async tell(
    tx: Tx,
    b: Row,
    to: BookingStatus,
    by: string | null,
    reason: string | null,
    data: Prisma.BookingUncheckedUpdateManyInput,
  ): Promise<void> {
    const vars = { ref: bookingNumber(b.number) };
    const event = {
      requested: 'booking_waiting',
      assigned: 'booking_assigned',
      on_the_way: 'booking_on_the_way',
      in_progress: 'booking_started',
      completed: 'booking_completed',
      cancelled: reason === NO_WORKER ? 'booking_no_worker' : 'booking_cancelled',
    } as const;
    await this.alerts.add(tx, event[to], b.customerId, { path: `/bookings/${b.id}`, vars, by });

    const worker = { path: '/provider/jobs', vars, by };
    if (b.provider && (to === 'requested' || to === 'assigned' || to === 'cancelled'))
      await this.alerts.add(tx, 'job_cancelled', b.provider.userId, worker);
    if (to === 'assigned') {
      const id = data.providerId as string;
      const { userId } = await tx.serviceProvider.findUniqueOrThrow({ where: { id } });
      await this.alerts.add(tx, 'job_assigned', userId, worker);
    }
    if (to === 'requested') {
      const slotStart = (data.slotStart as Date | undefined) ?? b.slotStart;
      const slotEnd = (data.slotEnd as Date | undefined) ?? b.slotEnd;
      await this.tellWorkers(tx, { ...b, slotStart, slotEnd }, b.providerId);
    }
  }

  private view(b: Row, as: Viewer): BookingView {
    const open = OPEN_BOOKING.includes(b.status);
    // Workers see where to go only while the job is theirs and open.
    const hide = as === 'pool' || (as === 'provider' && !open);
    const p = b.provider;
    return {
      id: b.id,
      number: bookingNumber(b.number),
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
        rating: average(p.ratingSum, p.ratingCount),
        ratingCount: p.ratingCount,
        experienceYears: p.experienceYears,
        photoId: p.photoCheckedAt ? p.photoFileId : null,
      },
      visit: {
        name: as === 'pool' ? b.visitName.split(' ')[0]! : b.visitName,
        phone: as === 'pool' ? '' : hide ? `••••••${b.visitPhone.slice(-4)}` : b.visitPhone,
        address: hide ? '' : b.visitAddress,
        pincode: b.visitPincode,
      },
      note: b.note,
      // The pool does not see why another worker gave the job back.
      events:
        as === 'pool'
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
}

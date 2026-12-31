import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { addressSchema, type AddressData, type AddressView } from '@nextzen/shared';
import { CurrentUser, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';

const MAX_ADDRESSES = 20;
const include = { city: { select: { slug: true } } } satisfies Prisma.AddressInclude;
type Row = Prisma.AddressGetPayload<{ include: typeof include }>;

const view = (a: Row): AddressView => ({
  id: a.id,
  type: a.type,
  name: a.name,
  phone: a.phone,
  line1: a.line1,
  line2: a.line2,
  landmark: a.landmark,
  city: a.city?.slug ?? null,
  cityName: a.cityName,
  state: a.state,
  pincode: a.pincode,
  isDefault: a.isDefault,
});

/** A customer's saved addresses. Exactly one is the default while any exist. */
@Injectable()
export class AddressesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<AddressView[]> {
    const rows = await this.prisma.address.findMany({
      where: { userId, deletedAt: null },
      include,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(view);
  }

  async save(userId: string, b: AddressData, id?: string): Promise<AddressView> {
    const city = await this.prisma.city.findFirst({ where: { slug: b.city, isActive: true } });
    if (!city) throw new BadRequestException('We do not deliver to this city yet');
    return this.prisma.$transaction(async (tx) => {
      const others = await tx.address.findMany({
        where: { userId, deletedAt: null, ...(id ? { id: { not: id } } : {}) },
        select: { id: true, isDefault: true },
      });
      if (id && !(await tx.address.findFirst({ where: { id, userId, deletedAt: null } })))
        throw new NotFoundException('Address not found');
      if (!id && others.length >= MAX_ADDRESSES)
        throw new BadRequestException('You have too many addresses. Delete one first.');
      const isDefault = b.isDefault || !others.some((o) => o.isDefault);
      if (isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      const data = {
        type: b.type,
        name: b.name,
        phone: b.phone,
        line1: b.line1,
        line2: b.line2 ?? null,
        landmark: b.landmark ?? null,
        cityId: city.id,
        cityName: city.nameEn,
        state: city.state,
        pincode: b.pincode,
        isDefault,
      };
      return view(
        id
          ? await tx.address.update({ where: { id }, data, include })
          : await tx.address.create({ data: { ...data, userId }, include }),
      );
    });
  }

  async remove(userId: string, id: string): Promise<{ ok: true }> {
    await this.prisma.$transaction(async (tx) => {
      const a = await tx.address.findFirst({ where: { id, userId, deletedAt: null } });
      if (!a) throw new NotFoundException('Address not found');
      await tx.address.update({
        where: { id },
        data: { deletedAt: new Date(), isDefault: false },
      });
      if (!a.isDefault) return;
      const next = await tx.address.findFirst({
        where: { userId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    });
    return { ok: true };
  }
}

@ApiTags('addresses')
@ApiBearerAuth()
@RequirePermissions('profile.manage.own')
@Controller('addresses')
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  @ApiOperation({ summary: 'My saved addresses, default first' })
  list(@CurrentUser() u: RequestUser) {
    return this.addresses.list(u.id);
  }

  @Post()
  create(@CurrentUser() u: RequestUser, @Body(new ZodPipe(addressSchema)) b: AddressData) {
    return this.addresses.save(u.id, b);
  }

  @Put(':id')
  update(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(addressSchema)) b: AddressData,
  ) {
    return this.addresses.save(u.id, b, id);
  }

  @Delete(':id')
  remove(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.addresses.remove(u.id, id);
  }
}

@Module({ controllers: [AddressesController], providers: [AddressesService] })
export class AddressesModule {}

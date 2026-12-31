import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  directoryAdminQuerySchema,
  directoryDecisionSchema,
  ownListingSchema,
  type DirectoryAdminQuery,
  type DirectoryDecision,
  type OwnListing,
} from '@nextzen/shared';
import { CurrentUser, RateLimit, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { OwnerListingsService } from './owner-listings.service';

/** "Add your shop": a free listing in the city search. Gives no selling rights. */
@ApiTags('directory')
@ApiBearerAuth()
@Controller('my/listings')
export class MyListingsController {
  constructor(private readonly listings: OwnerListingsService) {}

  @Get()
  @ApiOperation({ summary: 'Listings I added, with their approval status' })
  mine(@CurrentUser() u: RequestUser) {
    return this.listings.mine(u.id);
  }

  @Get('options')
  @ApiOperation({ summary: 'Cities, areas and categories for the form' })
  options() {
    return this.listings.options();
  }

  @Post()
  @RateLimit({ limit: 20, windowSec: 3600 })
  @RequirePermissions('profile.manage.own')
  @ApiOperation({ summary: 'Add a free listing; public after staff approve it' })
  add(@CurrentUser() u: RequestUser, @Body(new ZodPipe(ownListingSchema)) b: OwnListing) {
    return this.listings.save(u.id, b);
  }

  @Put(':id')
  @RateLimit({ limit: 40, windowSec: 3600 })
  @RequirePermissions('profile.manage.own')
  @ApiOperation({ summary: 'Correct my listing; it is checked again' })
  edit(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(ownListingSchema)) b: OwnListing,
  ) {
    return this.listings.save(u.id, b, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete my listing' })
  remove(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.listings.remove(u.id, id);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@RequirePermissions('catalog.manage.all')
@Controller('admin/directory')
export class AdminDirectoryController {
  constructor(private readonly listings: OwnerListingsService) {}

  @Get()
  @ApiOperation({ summary: 'Directory listings by status, oldest waiting first' })
  list(@Query(new ZodPipe(directoryAdminQuerySchema)) q: DirectoryAdminQuery) {
    return this.listings.adminList(q);
  }

  @Post(':id/status')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve, reject or hide a listing' })
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(directoryDecisionSchema)) b: DirectoryDecision,
  ) {
    return this.listings.decide(id, b);
  }
}

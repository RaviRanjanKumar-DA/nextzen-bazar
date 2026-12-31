import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { directoryQuerySchema, type DirectoryQuery } from '@nextzen/shared';
import { Public, RateLimit } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { DirectoryService } from './directory.service';

/** Open to everyone. The website calls it from one server address, so the limit is higher. */
@ApiTags('directory')
@Public()
@RateLimit({ limit: 600, windowSec: 60 })
@Controller('directory')
export class DirectoryController {
  constructor(private readonly directory: DirectoryService) {}

  @Get()
  @ApiOperation({ summary: 'Cities that have a directory, with the number of listings' })
  cities() {
    return this.directory.cities();
  }

  @Get(':city')
  @ApiOperation({ summary: 'Categories and areas of a city, with counts' })
  summary(@Param('city') city: string) {
    return this.directory.summary(city);
  }

  @Get(':city/listings')
  @ApiOperation({ summary: 'Search shops and services: q, category, area, near=lat,lng, page' })
  search(
    @Param('city') city: string,
    @Query(new ZodPipe(directoryQuerySchema)) query: DirectoryQuery,
  ) {
    return this.directory.search(city, query);
  }

  @Get(':city/listings/:id')
  @ApiOperation({ summary: 'One listing with its source' })
  detail(@Param('city') city: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.directory.detail(city, id);
  }
}

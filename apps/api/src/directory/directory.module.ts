import { Module } from '@nestjs/common';
import { AdminDirectoryController, MyListingsController } from './owner-listings.controller';
import { OwnerListingsService } from './owner-listings.service';
import { DirectoryController } from './directory.controller';
import { DirectoryService } from './directory.service';

/** City directory: public search, free listings added by owners, and staff approval. */
@Module({
  controllers: [DirectoryController, MyListingsController, AdminDirectoryController],
  providers: [DirectoryService, OwnerListingsService],
})
export class DirectoryModule {}

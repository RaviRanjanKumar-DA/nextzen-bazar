import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { FilesModule } from '../files/files.module';
import { AdminServicesController } from './admin-services.controller';
import { BookingsService } from './bookings.service';
import { ProviderController } from './provider.controller';
import { ProvidersService } from './providers.service';
import { ServiceCatalogService } from './service-catalog.service';
import { BookingsController, ServicesController } from './services.controller';

/** Home services: what can be booked, bookings, workers and the staff controls for them. */
@Module({
  imports: [AccountsModule, FilesModule],
  controllers: [
    ServicesController,
    BookingsController,
    ProviderController,
    AdminServicesController,
  ],
  providers: [ServiceCatalogService, BookingsService, ProvidersService],
})
export class ServicesModule {}

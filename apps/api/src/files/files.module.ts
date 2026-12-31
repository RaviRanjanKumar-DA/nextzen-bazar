import { createHash, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  CurrentUser,
  Public,
  RateLimit,
  RequirePermissions,
  type RequestUser,
} from '../access/decorators';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { sniffImage } from './image-type';
import { createStorage, STORAGE, type Storage } from './storage';

export const PRODUCT_IMAGE = 'product_image';
export const WORKER_PHOTO = 'worker_photo';
const FOLDER = { [PRODUCT_IMAGE]: 'products', [WORKER_PHOTO]: 'workers' };

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE) private readonly storage: Storage,
  ) {}

  async saveImage(
    ownerId: string,
    data: unknown,
    purpose: keyof typeof FOLDER = PRODUCT_IMAGE,
  ): Promise<{ id: string }> {
    const mimeType = Buffer.isBuffer(data) ? sniffImage(data) : null;
    if (!Buffer.isBuffer(data) || !mimeType)
      throw new BadRequestException('Upload a JPG, PNG or WebP photo');
    const key = `${FOLDER[purpose]}/${randomUUID()}.${mimeType.split('/')[1]}`;
    await this.storage.put(key, data, mimeType);
    return this.prisma.file.create({
      data: {
        ownerId,
        bucket: this.storage.bucket,
        key,
        visibility: 'public',
        mimeType,
        sizeBytes: data.length,
        sha256: createHash('sha256').update(data).digest('hex'),
        purpose,
      },
      select: { id: true },
    });
  }

  async readPublic(id: string): Promise<{ data: Buffer; mimeType: string }> {
    const file = await this.prisma.file.findFirst({
      where: { id, visibility: 'public', deletedAt: null },
    });
    const data = file && (await this.storage.get(file.key));
    if (!data) throw new NotFoundException('File not found');
    return { data, mimeType: file.mimeType };
  }
}

@ApiTags('files')
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @ApiBearerAuth()
  @Post('images')
  @RequirePermissions('catalog.manage.own')
  @RateLimit({ limit: 60, windowSec: 60 })
  @ApiConsumes('image/jpeg', 'image/png', 'image/webp')
  @ApiOperation({ summary: 'Upload one product photo (raw bytes as the request body, max 4 MB)' })
  upload(@CurrentUser() user: RequestUser, @Body() data: unknown) {
    return this.files.saveImage(user.id, data);
  }

  @Public()
  @RateLimit(false) // a shop page shows dozens of photos; browsers and CDNs cache them for good
  @Get(':id')
  @ApiOperation({ summary: 'A public file (product photo)' })
  async read(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { data, mimeType } = await this.files.readPublic(id);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.end(data);
  }
}

@Module({
  controllers: [FilesController],
  providers: [
    FilesService,
    { provide: STORAGE, inject: [ENV], useFactory: (env: Env) => createStorage(env) },
  ],
  exports: [FilesService],
})
export class FilesModule {}

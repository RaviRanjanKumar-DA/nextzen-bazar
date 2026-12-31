import { Controller, Get, HttpStatus, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public, RateLimit } from '../access/decorators';
import { HealthService } from './health.service';

const startedAt = Date.now();

@ApiTags('health')
@Public()
@RateLimit(false)
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness: the process is running (no dependency checks)' })
  live() {
    return { status: 'ok' };
  }

  @Get('ip')
  @ApiOperation({ summary: 'Your own address as the API sees it (to check the proxy settings)' })
  ip(@Req() req: Request) {
    return { ip: req.ip ?? null };
  }

  @Get()
  @ApiOperation({ summary: 'Readiness: database and Redis reachable (503 if not)' })
  async ready(@Res({ passthrough: true }) res: Response) {
    const checks = await this.health.check();
    const ok = Object.values(checks).every((c) => c.ok);
    res.status(ok ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: ok ? 'ok' : 'degraded',
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      checks,
    };
  }
}

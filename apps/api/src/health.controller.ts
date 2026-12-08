import { Controller, Get, Req, Res } from '@nestjs/common';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { HealthResponse } from '@cwos/api-contracts';
import { DatabaseService } from './common/database/database.service';

@Controller()
export class RootController {
  @Get()
  getRoot(@Req() req: Request, @Res() res: Response): void {
    const wantsHtml = Boolean(req.headers.accept?.includes('text/html'));
    const webIndexHtml = path.resolve(__dirname, '../../web/dist/index.html');
    if (wantsHtml && process.env.NODE_ENV !== 'test' && fs.existsSync(webIndexHtml)) {
      res.sendFile(webIndexHtml);
      return;
    }

    res.status(200).json({
      status: 'ok',
      service: 'creative-work-os-api',
      version: 'v1',
      health: '/v1/health'
    });
  }
}

@Controller('v1/health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async getHealth(): Promise<HealthResponse> {
    let dbConnected = false;
    try {
      await this.db.query('SELECT 1');
      dbConnected = true;
    } catch {
      dbConnected = false;
    }
    return {
      status: dbConnected ? 'ok' : 'degraded',
      version: 'v1',
      service: 'api',
      dbConnected,
      timestamp: new Date().toISOString()
    };
  }
}

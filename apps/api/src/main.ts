import 'reflect-metadata';
import fs from 'node:fs';
import path from 'node:path';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { AppModule, AppModuleOptions } from './app.module';
import { DomainExceptionFilter } from './common/filters/domain-exception.filter';

export async function createConfiguredNestApp(options?: AppModuleOptions): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(options), {
    logger: ['error', 'warn'],
    rawBody: true
  });

  app.useBodyParser('json', { limit: '4mb' });
  app.useGlobalFilters(new DomainExceptionFilter());
  app.enableCors({
    origin: process.env.WEB_ORIGIN ? process.env.WEB_ORIGIN.split(',') : false,
    credentials: true
  });

  return app;
}

if (require.main === module) {
  (async () => {
    const port = Number(process.env.PORT ?? 3001);
    const app = (await createConfiguredNestApp()) as NestExpressApplication;

    const webDistDir = path.resolve(__dirname, '../../web/dist');
    const webIndexHtml = path.join(webDistDir, 'index.html');
    if (fs.existsSync(webIndexHtml)) {
      app.useStaticAssets(webDistDir, { index: false });
      const expressInstance = app.getHttpAdapter().getInstance();
      expressInstance.get(/^(?!\/v1(?:\/|$)).*/, (req: Request, res: Response, next: NextFunction) => {
        if (!req.headers.accept?.includes('text/html') || req.path === '/') {
          next();
          return;
        }
        res.sendFile(webIndexHtml);
      });
    }

    await app.listen(port);
    console.info(`[api] listening on http://localhost:${port}/v1`);
  })().catch((err) => {
    console.error('[api] failed to start:', err);
    process.exit(1);
  });
}

import 'reflect-metadata';
import fs from 'node:fs';
import path from 'node:path';
import { INestApplication, type NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { AppModule, AppModuleOptions } from './app.module';
import { DomainExceptionFilter } from './common/filters/domain-exception.filter';
import { isPrivateLanAddress, readLanDeployment } from './lan-deployment';
import { validateRuntimeConfig } from './common/config/runtime-preflight';

export async function createConfiguredNestApp(options?: AppModuleOptions, httpsOptions?: NestApplicationOptions['httpsOptions']): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(options), {
    logger: ['error', 'warn'],
    rawBody: true,
    httpsOptions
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
    const lan = readLanDeployment();
    if (lan) process.env.WEB_ORIGIN = lan.web.origin;
    const preflight = validateRuntimeConfig();
    if (!preflight.ok) throw new Error(preflight.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join(' '));
    const port = lan?.port ?? Number(process.env.PORT ?? 3001);
    const app = (await createConfiguredNestApp(undefined, lan?.httpsOptions)) as NestExpressApplication;
    if (lan) {
      app.use((req: Request, res: Response, next: NextFunction) => {
        const client = req.socket.remoteAddress?.replace(/^::ffff:/i, '') ?? '';
        if (!isPrivateLanAddress(client) || req.headers.host?.toLowerCase() !== lan.web.host) {
          res.sendStatus(403);
          return;
        }
        res.setHeader('Referrer-Policy', 'no-referrer');
        next();
      });
    }
    app.use((_req: Request, res: Response, next: NextFunction) => {
      res.setHeader('Referrer-Policy', 'no-referrer');
      next();
    });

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

    app.enableShutdownHooks();
    if (lan) await app.listen(port, lan.host);
    else await app.listen(port);
    console.info(`[api] listening on ${lan?.web.origin ?? `http://localhost:${port}`}/v1`);
  })().catch((err) => {
    console.error('[api] failed to start:', err);
    process.exit(1);
  });
}

import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded, type NextFunction, type Request, type Response } from 'express';
import { AppModule } from './app.module';
import { AppEnv } from './config/env.schema';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const expressApp = app.getHttpAdapter().getInstance() as {
    set: (k: string, v: unknown) => void;
    disable: (k: string) => void;
  };
  expressApp.set('trust proxy', 1);
  expressApp.disable('x-powered-by');

  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains',
      );
    }
    next();
  });

  const configService = app.get(ConfigService<AppEnv, true>);

  const apiPrefix = configService.get('API_PREFIX', { infer: true });
  const port =
    configService.get('PORT', { infer: true }) ??
    configService.get('API_PORT', { infer: true });
  const corsOrigin = configService.get('CORS_ORIGIN', { infer: true });
  const appName = configService.get('APP_NAME', { infer: true });
  const appVersion = configService.get('APP_VERSION', { infer: true });

  app.setGlobalPrefix(apiPrefix);
  app.enableCors({
    origin: corsOrigin.split(',').map((origin) => origin.trim()),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  if (
    process.env.NODE_ENV !== 'production' ||
    process.env.ENABLE_SWAGGER === 'true'
  ) {
    const openApiConfig = new DocumentBuilder()
      .setTitle(appName)
      .setDescription('Modular Monolith REST API for Computer Institute ERP')
      .setVersion(appVersion)
      .addBearerAuth()
      .build();

    const documentFactory = () => SwaggerModule.createDocument(app, openApiConfig);
    SwaggerModule.setup('api/docs', app, documentFactory);
  }

  await app.listen(port, '0.0.0.0');
}

void bootstrap();

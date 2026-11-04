// src/main.ts
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { AppModule } from "./app.module.js";
import { PrismaService } from "./prisma/prisma.service.js";

const logger = new Logger("HTTP");

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: process.env.NODE_ENV === "production" ? ["error", "warn", "log"] : ["error", "warn", "log", "debug"],
    rawBody: true,
  });


  app.setGlobalPrefix('api/v1');

  // HTTP request logger
  app.use((req: any, res: any, next: any) => {
    const start = Date.now();
    res.on("finish", () => {
      const duration = Date.now() - start;
      logger.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`);
    });
    next();
  });

  // CORS: only the exact WEB_ORIGIN, allow Authorization and Content-Type, no credentials.
  app.enableCors({
    origin: process.env.WEB_ORIGIN,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
    credentials: false,
    maxAge: 86400,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const prismaService = app.get(PrismaService);
  prismaService.enableShutdownHooks(app);

  await app.listen(process.env.API_PORT ?? 4000);
  console.log(`🚀 API listening on http://localhost:${process.env.API_PORT ?? 4000}`);
}

void bootstrap();

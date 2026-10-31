// src/main.ts
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { AppModule } from "./app.module.js";
import { validateEnv } from "./config/env.validation.js";
import { PrismaService } from "./prisma/prisma.service.js";

// Validate env before bootstrapping. Fails fast with clear message.
validateEnv();

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: process.env.NODE_ENV === "production" ? ["error", "warn", "log"] : ["error", "warn", "log", "debug"],
  });

  // CORS: only the exact WEB_ORIGIN, allow Authorization and Content-Type, no credentials.
  app.enableCors({
    origin: process.env.WEB_ORIGIN,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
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

bootstrap();

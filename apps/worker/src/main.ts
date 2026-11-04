import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

async function bootstrap() {

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );

  const port = parseInt(process.env.WORKER_PORT ?? "4001", 10);
  await app.listen(port, "0.0.0.0");

  console.log(`Worker listening on port ${port}`);
}



bootstrap();


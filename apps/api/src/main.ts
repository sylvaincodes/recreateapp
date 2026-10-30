import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {

  console.log('--- ENV TEST [API] ---');
    console.log('API_TEST_VAR:', process.env.API_URL || 'NOT FOUND');
    console.log('----------------------');

  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.API_PORT ?? 4000);
}
await bootstrap();

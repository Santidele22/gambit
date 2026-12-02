import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);
	const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:4321')
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);

	app.enableCors({
		origin: origins,
		credentials: true,
		allowedHeaders: ['Content-Type', 'Authorization'],
	});

	const port = Number(process.env.PORT ?? 3000);
	await app.listen(port);
}

void bootstrap();

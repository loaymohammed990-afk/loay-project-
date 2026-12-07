import "reflect-metadata";
import { Module, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { MongooseModule } from "@nestjs/mongoose";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { config } from "./config";
import { Store } from "./store";
import { Cms } from "./cms";
import { OwnerGuard } from "./auth";
import { Media } from "./media";
import { migrateTechnologies } from "./migrate-technologies";
import {
  PublicController,
  AuthController,
  AdminController,
} from "./controllers";

import { Errors } from "./errors";
export { Errors } from "./errors";
export async function createApp() {
  const env = config();
  @Module({
    imports: [
      MongooseModule.forRoot(env.MONGODB_URI, {
        serverSelectionTimeoutMS: 10000,
      }),
    ],
    providers: [Store, Cms, OwnerGuard, Media],
    controllers: [PublicController, AuthController, AdminController],
  })
  class AppModule {}
  const app = await NestFactory.create(AppModule, {
    logger: env.NODE_ENV === "test" ? false : ["error", "warn", "log"],
  });
  app.setGlobalPrefix(env.API_BASE_PATH);
  app.use(
    `/${env.API_BASE_PATH}/admin`,
    (_req: any, res: any, next: () => void) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    },
  );
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: [env.ADMIN_ORIGIN, env.WEB_ORIGIN],
    credentials: true,
    allowedHeaders: ["Content-Type", "X-CSRF-Token"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
  const limit = (n: number) =>
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: n,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: {
        code: "RATE_LIMITED",
        message: "Please try again later",
        details: [],
      },
    });
  const base = `/${env.API_BASE_PATH}`;
  app.use(`${base}/admin/auth/login`, limit(10));
  app.use(`${base}/public/contact`, limit(5));
  app.use(`${base}/admin/media`, limit(60));
  app.useGlobalFilters(new Errors());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      errorHttpStatusCode: 422,
    }),
  );
  await app.init();
  await app.get(Store).indexes();
  await migrateTechnologies(app.get(Store));
  return app;
}

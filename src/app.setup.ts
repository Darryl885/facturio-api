import type { INestApplication } from "@nestjs/common";
import helmet from "helmet";
import { AllExceptionsFilter } from "./common/all-exceptions.filter.js";
import { createValidationPipe } from "./common/validation.js";

/** Configuration partagée par main.ts ET les tests : les tests exercent la vraie config. */
export function configureApp(app: INestApplication): void {
  app.use(helmet());
  app.setGlobalPrefix("v1");
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
}

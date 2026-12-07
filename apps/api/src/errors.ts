import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
const known: Record<string, string> = {
  "Technology is in use by a project": "TECHNOLOGY_IN_USE",
  "Choose existing published technologies": "TECHNOLOGY_UNAVAILABLE",
  "Invalid credentials": "INVALID_CREDENTIALS",
  "Current password incorrect": "CURRENT_PASSWORD_INCORRECT",
  "Revision conflict; reload before saving": "REVISION_CONFLICT",
  "Revision conflict": "REVISION_CONFLICT",
  "Media is in use by a draft or published record": "MEDIA_IN_USE",
  "Media is not ready": "MEDIA_NOT_READY",
  "Incorrect media type": "MEDIA_TYPE_MISMATCH",
  "R2 is not configured": "STORAGE_UNAVAILABLE",
  "Invalid CDN configuration": "STORAGE_UNAVAILABLE",
  "Both languages are required to publish": "PUBLISH_INCOMPLETE",
  "Arabic editorial content required": "PUBLISH_INCOMPLETE",
  "English editorial content required": "PUBLISH_INCOMPLETE",
  "Project cover required": "PUBLISH_INCOMPLETE",
};
const statusCodes: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  413: "FILE_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  422: "VALIDATION_ERROR",
  429: "RATE_LIMITED",
  503: "SERVICE_UNAVAILABLE",
};
export function serializeError(error: any) {
  const zod = error?.name === "ZodError" && Array.isArray(error.issues);
  const mongooseValidation = error?.name === "ValidationError" && error?.errors;
  const status =
    zod || mongooseValidation || error?.name === "CastError"
      ? 422
      : error?.code === 11000
        ? 409
        : error instanceof HttpException
          ? error.getStatus()
          : 500;
  const code =
    error?.code === 11000
      ? "DUPLICATE_IDENTIFIER"
      : status >= 500
        ? known[error?.message] || statusCodes[status] || "SERVER_ERROR"
        : known[error?.message] || statusCodes[status] || "BAD_REQUEST";
  let details: any[] = [];
  if (zod)
    details = error.issues.map((i: any) => ({
      path: i.path,
      message: i.message,
      rule: i.code,
      minimum: i.minimum,
      maximum: i.maximum,
    }));
  else if (mongooseValidation)
    details = Object.keys(error.errors).map((path) => ({
      path: path.split("."),
      message: "Invalid value",
      rule: "invalid_type",
    }));
  else if (error?.name === "CastError")
    details = [
      {
        path: [error.path || "id"],
        message: "Invalid value",
        rule: "invalid_format",
      },
    ];
  else if (error instanceof HttpException) {
    const response = error.getResponse();
    if (
      typeof response === "object" &&
      Array.isArray((response as any).message)
    )
      details = (response as any).message.map((m: any) => ({
        path: [typeof m === "string" ? m.split(" ")[0] : "data"],
        message: "Invalid value",
        rule: "custom",
      }));
    if (error.message === "File required")
      details = [
        {
          path: ["file"],
          message: "Required, received undefined",
          rule: "invalid_type",
        },
      ];
    if (error.message === "Arabic and English alt text required")
      details = ["altAr", "altEn"].map((field) => ({
        path: [field],
        message: "Required, received undefined",
        rule: "invalid_type",
      }));
  }
  return {
    status,
    body: {
      code,
      message:
        status >= 500
          ? "The service could not complete this request. Please try again."
          : zod
            ? "Invalid input"
            : code === "DUPLICATE_IDENTIFIER"
              ? "Identifier already exists"
              : code === "VALIDATION_ERROR"
                ? "Check the submitted fields."
                : code.replaceAll("_", " ").toLowerCase(),
      details,
      requestId: randomUUID(),
    },
  };
}
@Catch()
export class Errors implements ExceptionFilter {
  catch(error: any, host: ArgumentsHost) {
    const { status, body } = serializeError(error);
    if (status >= 500)
      Logger.error(
        {
          event: "request_failed",
          requestId: body.requestId,
          type: typeof error?.name === "string" ? error.name : "Unknown",
        },
        "API",
      );
    const response = host.switchToHttp().getResponse();
    response.status(status).json(body);
  }
}

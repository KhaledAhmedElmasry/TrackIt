/**
 * Centralized Application Error Classes and API Error Handler
 *
 * Provides standardized, typed error structures across all backend services
 * and controllers. Ensures internal stack traces and database credentials
 * are never leaked to the client.
 */

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { BRAND } from "../brand";
import { isDatabaseUnreachable } from "../db/mongodb";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "WRONG_PASSWORD"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMIT_EXCEEDED"
  | "EXTERNAL_SERVICE_ERROR"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_SERVER_ERROR";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode = 500,
    code: ErrorCode = "INTERNAL_SERVER_ERROR",
    details?: unknown
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message = "Something in this is not right. Please check it and try again.", details?: unknown) {
    super(message, 400, "VALIDATION_ERROR", details);
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Please sign in first.") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export { AuthenticationError as UnauthorizedError };

export class ForbiddenError extends AppError {
  constructor(message = "Access forbidden") {
    super(message, 403, "FORBIDDEN");
  }
}

/**
 * The password that confirms a step was wrong. It is not a 401, because the sign-in is
 * still good and an app must not end it.
 */
export class WrongPasswordError extends AppError {
  constructor(message = "This password is not right.") {
    super(message, 403, "WRONG_PASSWORD");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, 404, "NOT_FOUND");
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource already exists") {
    super(message, 409, "CONFLICT");
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many requests. Please try again later.") {
    super(message, 429, "RATE_LIMIT_EXCEEDED");
  }
}

export class ExternalServiceError extends AppError {
  constructor(service: string, message = "Upstream service failure") {
    super(`${service} error: ${message}`, 502, "EXTERNAL_SERVICE_ERROR");
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = `${BRAND.name} can't be reached right now. Please try again in a moment.`) {
    super(message, 503, "SERVICE_UNAVAILABLE");
  }
}

/**
 * Standardized API Error Handler
 * Converts thrown errors into clean, typed JSON responses with appropriate HTTP status codes.
 */
export function handleApiError(cause: unknown): NextResponse {
  // A short outage is not the fault of what was asked, and it can be asked again
  const error = isDatabaseUnreachable(cause) ? new ServiceUnavailableError() : cause;

  // Handle Zod validation errors
  if (error instanceof ZodError) {
    const formattedErrors = error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));

    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          // Surface the first problem in plain words so forms can show it directly
          message: formattedErrors[0]?.message || "Request validation failed",
          details: formattedErrors,
        },
      },
      { status: 400 }
    );
  }

  // Handle known operational AppErrors
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.statusCode }
    );
  }

  // Fallback for unexpected internal errors (logging without leaking secrets)
  console.error("Unhandled API Error:", error);

  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message:
          process.env.NODE_ENV === "development" && error instanceof Error
            ? error.message
            : "Something went wrong here. Please try again in a moment.",
      },
    },
    { status: 500 }
  );
}


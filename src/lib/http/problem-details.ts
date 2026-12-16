import { NextResponse } from "next/server";
import crypto from "crypto";

/**
 * Standard RFC 7807 Problem Details for HTTP APIs
 * Complies with Microsoft REST API Guidelines
 */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  traceId: string;
  timestamp: string;
  errors?: Record<string, string[]>;
}

export function createProblemDetails(
  status: number,
  title: string,
  detail: string,
  instance: string,
  errors?: Record<string, string[]>
): ProblemDetails {
  return {
    type: `https://api.omnibrand.io/errors/${status}`,
    title,
    status,
    detail,
    instance,
    traceId: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...(errors ? { errors } : {}),
  };
}

export function problemResponse(
  status: number,
  title: string,
  detail: string,
  instance: string,
  errors?: Record<string, string[]>
) {
  const body = createProblemDetails(status, title, detail, instance, errors);
  return NextResponse.json(body, {
    status,
    headers: {
      "Content-Type": "application/problem+json",
      "X-Trace-Id": body.traceId,
    },
  });
}

export function unauthorizedResponse(
  detail = "Authentication is required to access this resource",
  instance = "/api"
) {
  return problemResponse(401, "Unauthorized", detail, instance);
}

export function forbiddenResponse(
  detail = "You do not have permission to access this resource or tenant scope",
  instance = "/api"
) {
  return problemResponse(403, "Forbidden", detail, instance);
}

export function badRequestResponse(
  detail = "Invalid request payload or parameters",
  instance = "/api",
  errors?: Record<string, string[]>
) {
  return problemResponse(400, "Bad Request", detail, instance, errors);
}

export function notFoundResponse(
  detail = "The requested resource could not be found",
  instance = "/api"
) {
  return problemResponse(404, "Not Found", detail, instance);
}

export function conflictResponse(
  detail = "The resource is in conflict with the current state",
  instance = "/api"
) {
  return problemResponse(409, "Conflict", detail, instance);
}

export function serverErrorResponse(
  detail = "An internal server error occurred",
  instance = "/api"
) {
  return problemResponse(500, "Internal Server Error", detail, instance);
}


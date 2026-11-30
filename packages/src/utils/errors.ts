export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly metaSubcode?: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 400,
    code = "BAD_REQUEST",
    details?: Record<string, unknown>,
    metaSubcode?: number
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.metaSubcode = metaSubcode;
  }
}

/**
 * Formats an error into Hooklane's standard dashboard API JSON shape.
 */
export function formatDashboardError(err: unknown): {
  statusCode: number;
  body: { success: false; error: string; code?: string; details?: Record<string, unknown> };
} {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      body: {
        success: false,
        error: err.message,
        code: err.code,
        ...(err.details ? { details: err.details } : {}),
      },
    };
  }
  const message = err instanceof Error ? err.message : "An unexpected error occurred.";
  return {
    statusCode: 500,
    body: {
      success: false,
      error: message,
      code: "INTERNAL_ERROR",
    },
  };
}

/**
 * Formats an error into a Meta WhatsApp Cloud API compatible error response.
 */
export function formatMetaCompatError(
  err: unknown,
  traceId: string
): {
  statusCode: number;
  body: {
    error: {
      message: string;
      type: string;
      code: number;
      error_subcode?: number;
      fbtrace_id: string;
      hooklane_code: string;
      details?: Record<string, unknown>;
    };
  };
} {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      body: {
        error: {
          message: err.message,
          type: err.statusCode === 401 || err.statusCode === 403 ? "OAuthException" : "HooklaneApiException",
          code: err.statusCode === 401 ? 190 : err.statusCode === 429 ? 80007 : 100,
          ...(err.metaSubcode ? { error_subcode: err.metaSubcode } : {}),
          fbtrace_id: traceId,
          hooklane_code: err.code,
          ...(err.details ? { details: err.details } : {}),
        },
      },
    };
  }
  return {
    statusCode: 500,
    body: {
      error: {
        message: err instanceof Error ? err.message : "Internal messaging server error.",
        type: "HooklaneApiException",
        code: 131000,
        fbtrace_id: traceId,
        hooklane_code: "INTERNAL_ERROR",
      },
    },
  };
}

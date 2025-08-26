import { NextResponse } from "next/server"
import { z } from "zod"

export interface ApiResponse<T = any> {
  success: boolean
  data?: T
  error?: string
  code?: string
  meta?: {
    total?: number
    offset?: number
    limit?: number
    hasMore?: boolean
  }
  timestamp: string
}

export class ApiResponseHandler {
  static success<T>(data: T, message?: string, meta?: any): NextResponse {
    return NextResponse.json({
      success: true,
      data,
      message,
      meta,
      timestamp: new Date().toISOString(),
    })
  }

  static error(message: string, code?: string, statusCode = 500): NextResponse {
    return NextResponse.json({
      success: false,
      error: message,
      code,
      timestamp: new Date().toISOString(),
    }, { status: statusCode })
  }

  static validationError(errors: z.ZodError): NextResponse {
    return NextResponse.json({
      success: false,
      error: "Validation failed",
      code: "VALIDATION_ERROR",
      details: errors.errors.map(err => ({
        field: err.path.join('.'),
        message: err.message,
      })),
      timestamp: new Date().toISOString(),
    }, { status: 400 })
  }

  static unauthorized(message = "Authentication required"): NextResponse {
    return this.error(message, "AUTHENTICATION_ERROR", 401)
  }

  static forbidden(message = "Insufficient permissions"): NextResponse {
    return this.error(message, "AUTHORIZATION_ERROR", 403)
  }

  static notFound(message = "Resource not found"): NextResponse {
    return this.error(message, "NOT_FOUND_ERROR", 404)
  }

  static rateLimit(message = "Rate limit exceeded", retryAfter?: number): NextResponse {
    const response = this.error(message, "RATE_LIMIT_ERROR", 429)
    
    if (retryAfter) {
      response.headers.set("Retry-After", retryAfter.toString())
    }
    
    return response
  }

  static conflict(message = "Resource conflict"): NextResponse {
    return this.error(message, "CONFLICT_ERROR", 409)
  }

  static unprocessableEntity(message = "Unprocessable entity"): NextResponse {
    return this.error(message, "UNPROCESSABLE_ENTITY", 422)
  }

  // Helper for paginated responses
  static paginatedSuccess<T>(
    data: T[],
    total: number,
    offset: number,
    limit: number,
    message?: string
  ): NextResponse {
    return this.success(data, message, {
      total,
      offset,
      limit,
      hasMore: offset + limit < total,
    })
  }

  // Helper for created resources
  static created<T>(data: T, message?: string): NextResponse {
    const response = this.success(data, message)
    response.headers.set("Status", "201")
    return new NextResponse(response.body, {
      status: 201,
      headers: response.headers,
    })
  }

  // Helper for no content responses
  static noContent(): NextResponse {
    return new NextResponse(null, { status: 204 })
  }
}
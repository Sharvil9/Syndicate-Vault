import { createClient } from "@/lib/supabase/server"
import { NextRequest, NextResponse } from "next/server"
import { AppError, AuthenticationError, AuthorizationError } from "@/lib/utils/error-handler"
import { USER_ROLES, USER_STATUSES, type UserRole, type UserStatus } from "@/lib/constants/user"
import { logger } from "@/lib/utils/logger"
import { checkRateLimit } from "@/lib/utils/rate-limiting"
import { CSRFProtection } from "@/lib/utils/csrf"

export interface AuthenticatedUser {
  id: string
  email: string
  role: UserRole
  status: UserStatus
  full_name?: string
  avatar_url?: string
}

export interface AuthenticatedRequest extends NextRequest {
  user: AuthenticatedUser
  requestId: string
}

export async function requireAuth(request: NextRequest): Promise<AuthenticatedUser> {
  const supabase = createClient()
  if (!supabase) {
    throw new AppError("Database connection failed", "DATABASE_ERROR", 500)
  }

  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new AuthenticationError("Authentication required")
  }

  const { data: profile } = await supabase
    .from("users")
    .select("role, status, full_name, avatar_url")
    .eq("id", user.id)
    .single()

  if (!profile) {
    throw new AuthenticationError("User profile not found")
  }

  if (profile.status !== USER_STATUSES.APPROVED) {
    throw new AuthorizationError("Account pending approval")
  }

  return {
    id: user.id,
    email: user.email!,
    role: profile.role,
    status: profile.status,
    full_name: profile.full_name,
    avatar_url: profile.avatar_url,
  }
}

export async function requireAdmin(request: NextRequest): Promise<AuthenticatedUser> {
  const user = await requireAuth(request)
  
  if (user.role !== USER_ROLES.ADMIN) {
    throw new AuthorizationError("Admin access required")
  }
  
  return user
}

export function withAuth(
  handler: (request: NextRequest, user: AuthenticatedUser) => Promise<NextResponse>
) {
  return async (request: NextRequest): Promise<NextResponse> => {
    const requestId = crypto.randomUUID()
    const startTime = Date.now()

    try {
      // Add request ID to headers
      request.headers.set("x-request-id", requestId)

      // Rate limiting
      const ip = request.headers.get("x-forwarded-for") ?? "127.0.0.1"
      const { success, remaining, reset } = await checkRateLimit("api", ip)

      if (!success) {
        throw new AppError("Rate limit exceeded", "RATE_LIMIT_ERROR", 429)
      }

      // CSRF protection for state-changing operations
      if (["POST", "PUT", "DELETE", "PATCH"].includes(request.method)) {
        CSRFProtection.requireCSRF(request)
      }

      // Authenticate user
      const user = await requireAuth(request)

      // Log request
      logger.info("API request", {
        method: request.method,
        url: request.url,
        userId: user.id,
        userRole: user.role,
        ip,
        userAgent: request.headers.get("user-agent"),
        requestId,
      })

      // Execute handler
      const response = await handler(request, user)

      // Log response
      const duration = Date.now() - startTime
      logger.performance("API response", duration, {
        status: response.status,
        requestId,
        userId: user.id,
      })

      // Add response headers
      response.headers.set("X-Request-ID", requestId)
      response.headers.set("X-Response-Time", `${duration}ms`)
      response.headers.set("X-RateLimit-Remaining", remaining.toString())
      response.headers.set("X-RateLimit-Reset", reset.toString())

      return response
    } catch (error) {
      const duration = Date.now() - startTime
      logger.error("API error", {
        method: request.method,
        url: request.url,
        duration,
        requestId,
        error: error instanceof Error ? error.message : "Unknown error",
      })

      if (error instanceof AppError) {
        return NextResponse.json(
          {
            success: false,
            error: error.message,
            code: error.code,
            timestamp: new Date().toISOString(),
          },
          { 
            status: error.statusCode,
            headers: {
              "X-Request-ID": requestId,
              "X-Error-Code": error.code,
            }
          }
        )
      }

      return NextResponse.json(
        {
          success: false,
          error: "Internal server error",
          timestamp: new Date().toISOString(),
        },
        { 
          status: 500,
          headers: {
            "X-Request-ID": requestId,
          }
        }
      )
    }
  }
}

export function withAdminAuth(
  handler: (request: NextRequest, user: AuthenticatedUser) => Promise<NextResponse>
) {
  return withAuth(async (request: NextRequest, user: AuthenticatedUser) => {
    if (user.role !== USER_ROLES.ADMIN) {
      throw new AuthorizationError("Admin access required")
    }
    return await handler(request, user)
  })
}